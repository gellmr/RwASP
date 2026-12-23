$ErrorActionPreference = "Stop"

# Configuration Variables
$ProjectId       = "rwasp-gcp"
$Region          = "australia-southeast2" # Melbourne
$RepoName        = "rwasp-gcp-docker-repo"
$ServiceName     = "rwasp-app"
$SqlInstanceName = "rwasp-sql-instance"
$DatabaseName    = "rwasp_gcp_db"
$BucketName      = "rwasp-gcp-userpics"

# Secrets File (not in repo)
$SecretsFile = "C:\sensitive\rwasp-gcp\secrets.md"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " GCP Redeploy Script" -ForegroundColor Cyan
Write-Host " Project ID: $ProjectId" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Prerequisites Check (Fail Fast)
if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    Write-Error "gcloud CLI is not installed or not in PATH!"
    exit 1
}
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js / npx is not installed or not in PATH!"
    exit 1
}

# Ensure we target the correct GCP project...
gcloud config set project $ProjectId

# 1. Parse required secrets
Write-Host "`nReading secrets from $SecretsFile..."
$DbPassword = $null
$GoogleClientId = $null
$GoogleClientSecret = $null
$GeoapifyApiKey = $null
$CartoApiKey = $null
$OsrmServiceUrl = $null
$RegionBounds = $null
$WarehouseAddress = $null
$WarehouseLat     = $null
$WarehouseLng     = $null

$VipPassword     = $null
$VipUserName     = $null
$VipEmail        = $null
$VipId           = $null
$VipPasswordHash = $null
$VipPhoneNumber  = $null

if (-not (Test-Path $SecretsFile)) {
    Write-Error "Secrets file not found at $SecretsFile!"
    exit 1
}

$secretsContent = Get-Content $SecretsFile
$matchDb = $secretsContent | Select-String -Pattern "^DB_PASSWORD=(.*)$"
$matchGClientId = $secretsContent | Select-String -Pattern "^GOOGLE_CLIENT_ID=(.*)$"
$matchGSecret = $secretsContent | Select-String -Pattern "^GOOGLE_CLIENT_SECRET=(.*)$"
$matchGeoKey = $secretsContent | Select-String -Pattern "^GEOAPIFY_API_KEY=(.*)$"
$matchCartoKey = $secretsContent | Select-String -Pattern "^CARTO_API_KEY_PROD=(.*)$"   # We should never need to load CARTO_API_KEY_DEV here (because redeploy.ps1 is not used with DEV)
$matchOsrmUrl = $secretsContent | Select-String -Pattern "^OSRM_SERVICE_URL=(.*)$"
$matchRegionBounds = $secretsContent | Select-String -Pattern "^REGION_BOUNDS=(.*)$"
$matchWhAddress = $secretsContent | Select-String -Pattern "^WAREHOUSE_ADDRESS=(.*)$"
$matchWhLat     = $secretsContent | Select-String -Pattern "^WAREHOUSE_LAT=(.*)$"
$matchWhLng     = $secretsContent | Select-String -Pattern "^WAREHOUSE_LNG=(.*)$"

$matchVipPw    = $secretsContent | Select-String -Pattern "^Authentication__VIP__Password=(.*)$"
$matchVipUser  = $secretsContent | Select-String -Pattern "^Authentication__VIP__UserName=(.*)$"
$matchVipEmail = $secretsContent | Select-String -Pattern "^Authentication__VIP__Email=(.*)$"
$matchVipId    = $secretsContent | Select-String -Pattern "^Authentication__VIP__Id=(.*)$"
$matchVipHash  = $secretsContent | Select-String -Pattern "^Authentication__VIP__PasswordHash=(.*)$"
$matchVipPhone = $secretsContent | Select-String -Pattern "^Authentication__VIP__PhoneNumber=(.*)$"

if ($matchDb) { $DbPassword = $matchDb.Matches.Groups[1].Value.Trim() }
if ($matchGClientId) { $GoogleClientId = $matchGClientId.Matches.Groups[1].Value.Trim() }
if ($matchGSecret) { $GoogleClientSecret = $matchGSecret.Matches.Groups[1].Value.Trim() }
if ($matchGeoKey) { $GeoapifyApiKey = $matchGeoKey.Matches.Groups[1].Value.Trim() }
if ($matchCartoKey) { $CartoApiKey = $matchCartoKey.Matches.Groups[1].Value.Trim() }
if ($matchOsrmUrl) { $OsrmServiceUrl = $matchOsrmUrl.Matches.Groups[1].Value.Trim() }
if ($matchRegionBounds) { $RegionBounds = $matchRegionBounds.Matches.Groups[1].Value.Trim() }
if ($matchWhAddress) { $WarehouseAddress = $matchWhAddress.Matches.Groups[1].Value.Trim() }
if ($matchWhLat)     { $WarehouseLat     = $matchWhLat.Matches.Groups[1].Value.Trim() }
if ($matchWhLng)     { $WarehouseLng     = $matchWhLng.Matches.Groups[1].Value.Trim() }

if ($matchVipPw)    { $VipPassword     = $matchVipPw.Matches.Groups[1].Value.Trim() }
if ($matchVipUser)  { $VipUserName     = $matchVipUser.Matches.Groups[1].Value.Trim() }
if ($matchVipEmail) { $VipEmail        = $matchVipEmail.Matches.Groups[1].Value.Trim() }
if ($matchVipId)    { $VipId           = $matchVipId.Matches.Groups[1].Value.Trim() }
if ($matchVipHash)  { $VipPasswordHash = $matchVipHash.Matches.Groups[1].Value.Trim() }
if ($matchVipPhone) { $VipPhoneNumber  = $matchVipPhone.Matches.Groups[1].Value.Trim() }

if ([string]::IsNullOrWhiteSpace($DbPassword) -or [string]::IsNullOrWhiteSpace($GoogleClientId) -or [string]::IsNullOrWhiteSpace($GoogleClientSecret) -or [string]::IsNullOrWhiteSpace($CartoApiKey)) {
    Write-Error "Missing required secrets (DB_PASSWORD, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, or CARTO_API_KEY_PROD) in $SecretsFile."
    exit 1
}

# 2. Fetch the SQL Public IP and build connection string
Write-Host "Fetching Cloud SQL public IP..."
$SqlIp = gcloud sql instances describe $SqlInstanceName --format="value(ipAddresses[0].ipAddress)"
if ([string]::IsNullOrWhiteSpace($SqlIp)) {
    Write-Error "Could not fetch SQL IP. Is the instance running?"
    exit 1
}

# In .NET 8, database connection drivers attempt mandatory SSL/TLS transport encryption by default.
# When connecting directly to Google Cloud SQL over a public IP address without custom SSL certificates,
# the initial SSL handshake times out (Error 35).
# 
# We have set 'Encrypt=False' with 'TrustServerCertificate=True' to allow direct database connectivity.
#
# This approach is safe for our use case because...
#   1. Access is restricted by Cloud SQL firewall rules (Authorized Networks) to allowed Cloud Run IPs only.
#   2. Database login is protected by an extremely mathematically strong SQL administrator password.
#   3. The database contains only synthetic mock demonstration data (no real PII or real financial data).
#
# For an enterprise production system handling real customer data, this configuration should be upgraded
# to Google Cloud SQL Auth Proxy (using the '--add-cloudsql-instances' flag in Cloud Run). The Auth Proxy
# establishes a private, IAM-authenticated mTLS encrypted tunnel, removing public IP exposure completely.

$ConnectionString = "Server=$SqlIp;Database=$DatabaseName;User Id=sqlserver;Password=$DbPassword;TrustServerCertificate=True;Encrypt=False;MultipleActiveResultSets=true"

# 3. Create image tag
$ImageTag = "$Region-docker.pkg.dev/$ProjectId/$RepoName/rwasp-image:latest"

Write-Host "`n[1/2] Submitting build to Google Cloud Build..." -ForegroundColor Green
$RootPath = Resolve-Path "$PSScriptRoot\.."
gcloud builds submit "$RootPath" `
  --config "$RootPath\gcp\cloudbuild.yaml" `
  --substitutions="^#^_IMAGE_TAG=$ImageTag#_VITE_GOOGLE_CLIENT_ID=$GoogleClientId#_VITE_GEOAPIFY_API_KEY=$GeoapifyApiKey#_VITE_CARTO_API_KEY=$CartoApiKey#_VITE_REGION_BOUNDS=$RegionBounds#_VITE_WAREHOUSE_LAT=$WarehouseLat#_VITE_WAREHOUSE_LNG=$WarehouseLng#_VITE_WAREHOUSE_ADDRESS=$WarehouseAddress"

if ($LASTEXITCODE -ne 0) {
    Write-Error "Cloud Build failed!"
    exit 1
}

Write-Host "`n[2/2] Deploying image to Cloud Run..." -ForegroundColor Green
gcloud run deploy $ServiceName `
  --image $ImageTag `
  --region $Region `
  --allow-unauthenticated `
  --set-env-vars="^#^ConnectionStrings__StoreContext=$ConnectionString#Authentication__Google__ClientId=$GoogleClientId#Authentication__Google__ClientSecret=$GoogleClientSecret#GCP__StorageBucketName=$BucketName#RUN_MIGRATIONS=true#Authentication__VIP__Password=$VipPassword#Authentication__VIP__UserName=$VipUserName#Authentication__VIP__Email=$VipEmail#Authentication__VIP__Id=$VipId#Authentication__VIP__PasswordHash=$VipPasswordHash#Authentication__VIP__PhoneNumber=$VipPhoneNumber#OSRM_SERVICE_URL=$OsrmServiceUrl#VITE_REGION_BOUNDS=$RegionBounds#WAREHOUSE_LAT=$WarehouseLat#WAREHOUSE_LNG=$WarehouseLng#WAREHOUSE_ADDRESS=$WarehouseAddress"

if ($LASTEXITCODE -ne 0) {
    Write-Error "Cloud Run deploy failed!"
    exit 1
}

# Ensure RwASP compute service account has invoker permission on ss-osrm
Write-Host "Ensuring IAM invoker permission on ss-osrm for RwASP compute service account..." -ForegroundColor Cyan
$projectNum = (& cmd /c "gcloud projects describe $ProjectId --format=`"value(projectNumber)`" 2>NUL").Trim()
if (![string]::IsNullOrWhiteSpace($projectNum)) {
    & cmd /c "gcloud run services add-iam-policy-binding ss-osrm --project=ss-osrm --member=`"serviceAccount:$projectNum-compute@developer.gserviceaccount.com`" --role=`"roles/run.invoker`" --region=australia-southeast1 --quiet 2>NUL" | Out-Null
}

Write-Host "[3/3] Updating Firebase Hosting proxy..."
# Ensure the proxy public folder exists so Firebase deploy doesn't fail
if (!(Test-Path "proxypub")) {
    New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot "proxypub") | Out-Null
}

# Attempt to deploy using cached credentials
$ConfigPath = Join-Path $PSScriptRoot "firebase.json"
& cmd /c "npx --yes firebase-tools deploy --only hosting --config `"$ConfigPath`" --project rwasp-gcp"

# If it fails due to authentication, prompt for login once and retry
if ($LASTEXITCODE -ne 0) {
    Write-Host "Firebase authentication token missing or expired. Opening login flow..." -ForegroundColor Yellow
    & cmd /c "npx --yes firebase-tools login"
    
    # Retry deployment after successful login
    & cmd /c "npx --yes firebase-tools deploy --only hosting --config `"$ConfigPath`" --project rwasp-gcp"
}

if ($LASTEXITCODE -eq 0) {
    Write-Host "`nRedeploy complete!" -ForegroundColor Cyan
    $Url = gcloud run services describe $ServiceName --region $Region --format="value(status.url)"
    Write-Host "Your app is live at: $Url" -ForegroundColor Green
} else {
    Write-Error "Firebase hosting deployment failed!"
    exit 1
}

