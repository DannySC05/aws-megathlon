<#
.SYNOPSIS
  Compila la SPA con las salidas de la pila y la publica en Amplify Hosting (despliegue manual por zip).
.DESCRIPTION
  Los valores VITE_* (URL de API, dominio y client id de Cognito) son publicos por diseno; no hay secretos.
#>
[CmdletBinding()]
param([string]$AwsProfile = $env:AWS_PROFILE, [string]$Region = 'us-east-1')
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_salidas.ps1"
$perfil = @(); if ($AwsProfile) { $perfil = @('--profile', $AwsProfile) }
$raiz = Split-Path -Parent $PSScriptRoot
$front = Join-Path $raiz 'frontend'

$env:VITE_API_URL = $Salidas.ApiUrl
$env:VITE_AUTH_PROVIDER = 'cognito'
$env:VITE_COGNITO_DOMAIN = $Salidas.CognitoDomain
$env:VITE_COGNITO_CLIENT_ID = $Salidas.UserPoolClientId
Push-Location $front
try { npm ci; if ($LASTEXITCODE) { throw 'npm ci fallo' }; npm run build; if ($LASTEXITCODE) { throw 'build fallo' } } finally { Pop-Location }

$zip = Join-Path $raiz 'frontend\dist.zip'
if (Test-Path $zip) { Remove-Item $zip }
# Zip con rutas '/' (Compress-Archive de PowerShell 5.1 usa '\' y Amplify no encuentra los assets: pagina en blanco).
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$dist = (Resolve-Path (Join-Path $front 'dist')).Path.TrimEnd('\')
$z = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
try {
  Get-ChildItem $dist -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($dist.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $rel) | Out-Null
  }
} finally { $z.Dispose() }

# Si quedó un despliegue anterior sin terminar (PENDING), se cancela: Amplify no permite crear otro mientras exista.
$jobs = & aws amplify list-jobs --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch --max-results 5 @perfil --region $Region --no-cli-pager --output json | ConvertFrom-Json
foreach ($j in @($jobs.jobSummaries | Where-Object { $_.status -in @('PENDING', 'PROVISIONING', 'RUNNING') })) {
  Write-Host "Cancelando el despliegue anterior sin terminar (job $($j.jobId), $($j.status))..." -ForegroundColor Yellow
  & aws amplify stop-job --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch --job-id $j.jobId @perfil --region $Region --no-cli-pager | Out-Null
  Start-Sleep -Seconds 5
}

$dep = & aws amplify create-deployment --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch @perfil --region $Region --no-cli-pager --output json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $dep.zipUploadUrl) { throw 'Amplify no aceptó el despliegue (ver el mensaje de arriba). Espera un minuto y vuelve a ejecutar este script.' }
Invoke-RestMethod -Method Put -Uri $dep.zipUploadUrl -InFile $zip -ContentType 'application/zip' | Out-Null
& aws amplify start-deployment --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch --job-id $dep.jobId @perfil --region $Region --no-cli-pager | Out-Null
if ($LASTEXITCODE -ne 0) { throw "No se pudo iniciar el despliegue $($dep.jobId) en Amplify." }
Remove-Item $zip
Write-Host "Despliegue iniciado (job $($dep.jobId)). URL: $($Salidas.FrontendUrl)" -ForegroundColor Green
Write-Host 'Si la pagina aun no responde, espera 1-2 minutos a que Amplify termine el despliegue.'
