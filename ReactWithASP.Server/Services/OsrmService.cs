using System;
using System.Collections.Generic;
using System.Globalization;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace ReactWithASP.Server.Services
{
  public interface IOsrmService
  {
    Task<SingleOrderRouteResultDTO> CalculateSingleOrderRouteAsync(double destLat, double destLng, string? orderId = null, double? originLat = null, double? originLng = null);
    Task<MultiStopRouteResultDTO> CalculateMultiStopRouteAsync(List<NamedStopDTO> stops, double? warehouseLat = null, double? warehouseLng = null);
    Task<AllInsideResultDTO> CheckAllInsideAsync(List<LocationPointDTO> locations);
  }

  public class LocationPointDTO
  {
    [JsonPropertyName("lat")]
    public double Lat { get; set; }

    [JsonPropertyName("lng")]
    public double Lng { get; set; }
  }

  public class NamedStopDTO
  {
    [JsonPropertyName("id")]
    public string? Id { get; set; }

    [JsonPropertyName("location")]
    public LocationPointDTO Location { get; set; } = new LocationPointDTO();
  }

  public class SingleOrderRouteResultDTO
  {
    public bool Available { get; set; }
    public string? Reason { get; set; }
    public string? OrderId { get; set; }
    public LocationPointDTO? Origin { get; set; }
    public LocationPointDTO? Destination { get; set; }
    public double DistanceKm { get; set; }
    public double DurationMinutes { get; set; }
    public DateTimeOffset? EstimatedDeliveryDate { get; set; }
    public string? Polyline { get; set; }
    public List<List<double>> Coordinates { get; set; } = new List<List<double>>();
    public List<object> Steps { get; set; } = new List<object>();
  }

  public class StopWaypointDTO
  {
    [JsonPropertyName("stop_id")]
    public string? StopId { get; set; }

    [JsonPropertyName("waypoint_order")]
    public int WaypointOrder { get; set; }

    [JsonPropertyName("location")]
    public LocationPointDTO Location { get; set; } = new LocationPointDTO();

    [JsonPropertyName("distance_from_previous_meters")]
    public double DistanceFromPreviousMeters { get; set; }

    [JsonPropertyName("duration_from_previous_seconds")]
    public double DurationFromPreviousSeconds { get; set; }
  }

  public class MultiStopRouteResultDTO
  {
    public bool Available { get; set; }
    public string? Reason { get; set; }

    [JsonPropertyName("warehouse")]
    public LocationPointDTO? Warehouse { get; set; }

    [JsonPropertyName("total_distance_km")]
    public double TotalDistanceKm { get; set; }

    [JsonPropertyName("total_duration_minutes")]
    public double TotalDurationMinutes { get; set; }

    [JsonPropertyName("ordered_stops")]
    public List<StopWaypointDTO> OrderedStops { get; set; } = new List<StopWaypointDTO>();

    [JsonPropertyName("polyline")]
    public string? Polyline { get; set; }

    [JsonPropertyName("coordinates")]
    public List<List<double>> Coordinates { get; set; } = new List<List<double>>();
  }

  public class LocationInsideItemDTO
  {
    [JsonPropertyName("location")]
    public LocationPointDTO Location { get; set; } = new LocationPointDTO();

    [JsonPropertyName("inside")]
    public bool Inside { get; set; }

    [JsonPropertyName("distance_to_road_meters")]
    public double? DistanceToRoadMeters { get; set; }
  }

  public class AllInsideResultDTO
  {
    public bool Available { get; set; }
    [JsonPropertyName("all_inside")]
    public bool AllInside { get; set; }
    [JsonPropertyName("results")]
    public List<LocationInsideItemDTO> Results { get; set; } = new List<LocationInsideItemDTO>();
  }

  public class OsrmService : IOsrmService
  {
    private readonly IConfiguration _config;
    private readonly IGoogleOidcTokenService _tokenService;
    private readonly ILogger<OsrmService> _logger;
    private readonly HttpClient _httpClient;

    private readonly string _serviceUrl;

    public OsrmService(IConfiguration config, IGoogleOidcTokenService tokenService, ILogger<OsrmService> logger, HttpClient httpClient)
    {
      _config = config;
      _tokenService = tokenService;
      _logger = logger;
      _httpClient = httpClient;
      string? configuredUrl = _config["OSRM_SERVICE_URL"] ?? _config["OsrmServiceUrl"];
      if (string.IsNullOrWhiteSpace(configuredUrl)){
        throw new InvalidOperationException("OSRM_SERVICE_URL is not configured.");
      }
      _serviceUrl = configuredUrl.TrimEnd('/');
    }

    private async Task<HttpRequestMessage> CreateAuthorizedRequestAsync(HttpMethod method, string path, object? bodyPayload = null)
    {
      string requestUrl = $"{_serviceUrl}{path}";
      var request = new HttpRequestMessage(method, requestUrl);

      string? token = await _tokenService.GetIdTokenAsync(_serviceUrl);
      if (!string.IsNullOrEmpty(token))
      {
        request.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", token);
      }

      if (bodyPayload != null)
      {
        string json = JsonSerializer.Serialize(bodyPayload);
        request.Content = new StringContent(json, Encoding.UTF8, "application/json");
      }

      return request;
    }

    public async Task<SingleOrderRouteResultDTO> CalculateSingleOrderRouteAsync(double destLat, double destLng, string? orderId = null, double? originLat = null, double? originLng = null)
    {
      var payload = new Dictionary<string, object>
      {
        ["destination"] = new { lat = destLat, lng = destLng }
      };
      if (!string.IsNullOrEmpty(orderId))
      {
        payload["order_id"] = orderId;
      }
      if (originLat.HasValue && originLng.HasValue)
      {
        payload["origin"] = new { lat = originLat.Value, lng = originLng.Value };
      }

      for (int attempt = 1; attempt <= 2; attempt++)
      {
        try
        {
          using var request = await CreateAuthorizedRequestAsync(HttpMethod.Post, "/single-order", payload);
          using var cts = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(15));

          var response = await _httpClient.SendAsync(request, cts.Token);
          if (!response.IsSuccessStatusCode)
          {
            if (attempt < 2)
            {
              await Task.Delay(1000);
              continue;
            }
            return new SingleOrderRouteResultDTO
            {
              Available = false,
              Reason = $"OSRM microservice returned HTTP {response.StatusCode}"
            };
          }

          string json = await response.Content.ReadAsStringAsync();
          using var doc = JsonDocument.Parse(json);
          var root = doc.RootElement;

          double distKm = root.GetProperty("distance_km").GetDouble();
          double durMins = root.GetProperty("duration_minutes").GetDouble();
          string polyline = root.GetProperty("polyline").GetString() ?? "";

          DateTimeOffset estDate = DateTimeOffset.UtcNow.AddDays(1);

          List<List<double>> coords = new List<List<double>>();
          if (root.TryGetProperty("coordinates", out var coordsArr))
          {
            foreach (var pt in coordsArr.EnumerateArray())
            {
              coords.Add(new List<double> { pt[0].GetDouble(), pt[1].GetDouble() });
            }
          }

          string? latRaw = _config["WAREHOUSE_LAT"] ?? _config["Warehouse__Latitude"];
          string? lngRaw = _config["WAREHOUSE_LNG"] ?? _config["Warehouse__Longitude"];

          if (!double.TryParse(latRaw, NumberStyles.Float, CultureInfo.InvariantCulture, out double whLat)){
            throw new InvalidOperationException("Warehouse lat must be configured as a valid number.");
          }

          if (!double.TryParse(lngRaw, NumberStyles.Float, CultureInfo.InvariantCulture, out double whLng)){
            throw new InvalidOperationException("Warehouse long must be configured as a valid number.");
          }

          return new SingleOrderRouteResultDTO
          {
            Available = true,
            OrderId = orderId,
            DistanceKm = distKm,
            DurationMinutes = durMins,
            EstimatedDeliveryDate = estDate,
            Polyline = polyline,
            Coordinates = coords,
            Origin = new LocationPointDTO { Lat = originLat ?? whLat, Lng = originLng ?? whLng },
            Destination = new LocationPointDTO { Lat = destLat, Lng = destLng }
          };
        }
        catch (Exception ex)
        {
          _logger.LogWarning(ex, "CalculateSingleOrderRouteAsync attempt {Attempt} failed.", attempt);
          if (attempt < 2)
          {
            await Task.Delay(1000);
          }
        }
      }

      return new SingleOrderRouteResultDTO
      {
        Available = false,
        Reason = "ETA mapping service is currently unavailable"
      };
    }

    public async Task<MultiStopRouteResultDTO> CalculateMultiStopRouteAsync(List<NamedStopDTO> stops, double? warehouseLat = null, double? warehouseLng = null)
    {
      try
      {
        var payload = new Dictionary<string, object>
        {
          ["stops"] = stops
        };
        if (warehouseLat.HasValue && warehouseLng.HasValue)
        {
          payload["warehouse"] = new { lat = warehouseLat.Value, lng = warehouseLng.Value };
        }

        using var request = await CreateAuthorizedRequestAsync(HttpMethod.Post, "/multi-stop", payload);
        using var cts = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(10));

        var response = await _httpClient.SendAsync(request, cts.Token);
        if (!response.IsSuccessStatusCode)
        {
          return new MultiStopRouteResultDTO
          {
            Available = false,
            Reason = $"OSRM microservice returned HTTP {response.StatusCode}"
          };
        }

        string json = await response.Content.ReadAsStringAsync();
        var result = JsonSerializer.Deserialize<MultiStopRouteResultDTO>(json, new JsonSerializerOptions
        {
          PropertyNameCaseInsensitive = true
        });

        if (result != null)
        {
          result.Available = true;
          return result;
        }
      }
      catch (Exception ex)
      {
        _logger.LogWarning(ex, "Failed to calculate multi-stop route from OSRM.");
      }

      return new MultiStopRouteResultDTO
      {
        Available = false,
        Reason = "Multi-stop routing service is currently unavailable"
      };
    }

    public async Task<AllInsideResultDTO> CheckAllInsideAsync(List<LocationPointDTO> locations)
    {
      try
      {
        var payload = new { locations = locations, max_distance_meters = 2000.0 };
        using var request = await CreateAuthorizedRequestAsync(HttpMethod.Post, "/all-inside", payload);
        using var cts = new System.Threading.CancellationTokenSource(TimeSpan.FromSeconds(5));

        var response = await _httpClient.SendAsync(request, cts.Token);
        if (response.IsSuccessStatusCode)
        {
          string json = await response.Content.ReadAsStringAsync();
          var res = JsonSerializer.Deserialize<AllInsideResultDTO>(json, new JsonSerializerOptions
          {
            PropertyNameCaseInsensitive = true
          });
          if (res != null)
          {
            res.Available = true;
            return res;
          }
        }
      }
      catch (Exception ex)
      {
        _logger.LogWarning(ex, "Failed to check all-inside map coverage from OSRM.");
      }

      return new AllInsideResultDTO { Available = false, AllInside = false };
    }
  }
}
