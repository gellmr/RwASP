# Helper script to start the .NET backend on localhost.
# Loads secrets and then kicks off dotnet run.

# Example usage
# ./dotnet-run--https.ps1
# ./dotnet-run--https.ps1 -UseDebug

[CmdletBinding()]
param (
  [switch]$UseDebug
)

# Ensure we are in location where the current ps1 is physically stored.
Set-Location $PSScriptRoot

# Check gcloud auth token before loading secrets / starting backend.
# Note: gcloud auth print-access-token refreshes an expired refresh token automatically
# if one exists; it only fails when unauthenticated, revoked, or offline.
$null = gcloud auth print-access-token --quiet 2>$null
if ($LASTEXITCODE -ne 0) {
  Write-Host "No valid gcloud auth token found. Press Enter to launch 'gcloud auth login'..." -ForegroundColor Red
  [void](Read-Host)

  gcloud auth login
  if ($LASTEXITCODE -ne 0) {
    throw "gcloud auth login failed or was cancelled."
  }

  $null = gcloud auth print-access-token --quiet
  if ($LASTEXITCODE -ne 0) {
    throw "Still unable to obtain a gcloud access token after login."
  }
}

# Load secrets into the local powershell enviro session...
& "C:\sensitive\rwasp-gcp\load-secrets.ps1"

# Build the argument list dynamically based on the -UseDebug switch
$dotnetArgs = @('--launch-profile', 'https')

if ($UseDebug) {
  $dotnetArgs += '--configuration'
  $dotnetArgs += 'Debug'
  Write-Host "dotnet run $($dotnetArgs -join ' ')" -ForegroundColor Magenta
  dotnet run @dotnetArgs
} else {
  Write-Host 'dotnet run --launch-profile "https"' -ForegroundColor Magenta
  dotnet run --launch-profile "https"
}
