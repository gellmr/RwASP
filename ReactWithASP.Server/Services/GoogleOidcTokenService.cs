using System;
using System.Diagnostics;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using Google.Apis.Auth.OAuth2;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace ReactWithASP.Server.Services
{
  public interface IGoogleOidcTokenService
  {
    Task<string?> GetIdTokenAsync(string targetAudience);
  }

  public class GoogleOidcTokenService : IGoogleOidcTokenService
  {
    private readonly IConfiguration _config;
    private readonly ILogger<GoogleOidcTokenService> _logger;
    private readonly HttpClient _httpClient;

    private string? _cachedToken;
    private DateTimeOffset _tokenExpiry = DateTimeOffset.MinValue;
    private readonly object _lockObj = new object();

    public GoogleOidcTokenService(IConfiguration config, ILogger<GoogleOidcTokenService> logger, HttpClient httpClient)
    {
      _config = config;
      _logger = logger;
      _httpClient = httpClient;
    }

    public async Task<string?> GetIdTokenAsync(string targetAudience)
    {
      // 1. Manual environment / config override check (useful for dev/testing)
      string? envOverride = Environment.GetEnvironmentVariable("OSRM_ID_TOKEN") ?? _config["OSRM_ID_TOKEN"];
      if (!string.IsNullOrWhiteSpace(envOverride))
      {
        return envOverride.Trim();
      }

      // 2. Check in-memory cache (valid if more than 3 minutes remaining)
      lock (_lockObj)
      {
        if (!string.IsNullOrEmpty(_cachedToken) && _tokenExpiry > DateTimeOffset.UtcNow.AddMinutes(3))
        {
          return _cachedToken;
        }
      }

      // 3. Try Cloud Run instance metadata server first (if running on GCP Cloud Run)
      string? metadataToken = await GetMetadataServerIdTokenAsync(targetAudience);
      if (!string.IsNullOrEmpty(metadataToken))
      {
        CacheToken(metadataToken, DateTimeOffset.UtcNow.AddMinutes(50));
        return metadataToken;
      }

      // 4. Try local gcloud CLI token generation (for local dev workstation)
      string? gcloudToken = GetGcloudIdentityToken(targetAudience);
      if (!string.IsNullOrEmpty(gcloudToken))
      {
        CacheToken(gcloudToken, DateTimeOffset.UtcNow.AddMinutes(45));
        return gcloudToken;
      }

      // 5. Try native GoogleCredential OIDC provider or IAM Service Account Impersonation
      try
      {
        var credential = await GoogleCredential.GetApplicationDefaultAsync();

        if (credential.IsCreateScopedRequired == false)
        {
          try
          {
            var oidcToken = await credential.GetOidcTokenAsync(OidcTokenOptions.FromTargetAudience(targetAudience));
            string? token = await oidcToken.GetAccessTokenAsync();
            if (!string.IsNullOrEmpty(token))
            {
              CacheToken(token, DateTimeOffset.UtcNow.AddMinutes(50));
              return token;
            }
          }
          catch (InvalidOperationException ex)
          {
            _logger.LogDebug(ex, "Underlying ADC is not a native OIDC token provider. Falling back to IAM Credentials API.");
          }
        }

        // IAM Credentials API fallback
        string serviceAccountEmail = _config["GCP:ServiceAccountEmail"] ?? _config["SERVICE_ACCOUNT_EMAIL"] ?? "default";
        string iamUrl = $"https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/{serviceAccountEmail}:generateIdToken";
        
        var reqPayload = new
        {
          audience = targetAudience,
          includeEmail = true
        };

        var request = new HttpRequestMessage(HttpMethod.Post, iamUrl)
        {
          Content = new StringContent(JsonSerializer.Serialize(reqPayload), Encoding.UTF8, "application/json")
        };

        string? accessToken = await credential.UnderlyingCredential.GetAccessTokenForRequestAsync();
        if (!string.IsNullOrEmpty(accessToken))
        {
          request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);
        }

        var response = await _httpClient.SendAsync(request);
        if (response.IsSuccessStatusCode)
        {
          string json = await response.Content.ReadAsStringAsync();
          using var doc = JsonDocument.Parse(json);
          if (doc.RootElement.TryGetProperty("token", out var tokenProp))
          {
            string idToken = tokenProp.GetString()!;
            CacheToken(idToken, DateTimeOffset.UtcNow.AddMinutes(50));
            return idToken;
          }
        }
      }
      catch (Exception ex)
      {
        _logger.LogError(ex, "Failed to generate Google OIDC ID token.");
      }

      return null;
    }

    private async Task<string?> GetMetadataServerIdTokenAsync(string targetAudience)
    {
      try
      {
        string metadataUrl = $"http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience={Uri.EscapeDataString(targetAudience)}";
        using var req = new HttpRequestMessage(HttpMethod.Get, metadataUrl);
        req.Headers.Add("Metadata-Flavor", "Google");

        using var cts = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(3));
        var res = await _httpClient.SendAsync(req, cts.Token);
        if (res.IsSuccessStatusCode)
        {
          string token = (await res.Content.ReadAsStringAsync()).Trim();
          if (!string.IsNullOrEmpty(token))
          {
            return token;
          }
        }
      }
      catch
      {
        // Not running in Cloud Run environment
      }
      return null;
    }

    private string? GetGcloudIdentityToken(string targetAudience)
    {
      try
      {
        var psi = new ProcessStartInfo
        {
          FileName = "cmd.exe",
          Arguments = $"/c gcloud auth print-identity-token --audiences=\"{targetAudience}\"",
          RedirectStandardOutput = true,
          RedirectStandardError = true,
          UseShellExecute = false,
          CreateNoWindow = true
        };
        using var proc = Process.Start(psi);
        if (proc != null)
        {
          string output = proc.StandardOutput.ReadToEnd().Trim();
          proc.WaitForExit(5000);
          if (proc.ExitCode == 0 && !string.IsNullOrWhiteSpace(output))
          {
            return output;
          }
        }

        // Secondary fallback without --audiences flag
        var psiFallback = new ProcessStartInfo
        {
          FileName = "cmd.exe",
          Arguments = "/c gcloud auth print-identity-token",
          RedirectStandardOutput = true,
          RedirectStandardError = true,
          UseShellExecute = false,
          CreateNoWindow = true
        };
        using var procFb = Process.Start(psiFallback);
        if (procFb != null)
        {
          string outputFb = procFb.StandardOutput.ReadToEnd().Trim();
          procFb.WaitForExit(5000);
          if (procFb.ExitCode == 0 && !string.IsNullOrWhiteSpace(outputFb))
          {
            return outputFb;
          }
        }
      }
      catch (Exception ex)
      {
        _logger.LogWarning(ex, "gcloud CLI identity token generation skipped.");
      }
      return null;
    }

    private void CacheToken(string token, DateTimeOffset expiry)
    {
      lock (_lockObj)
      {
        _cachedToken = token;
        _tokenExpiry = expiry;
      }
    }
  }
}
