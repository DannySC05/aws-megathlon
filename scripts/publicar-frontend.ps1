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
Compress-Archive -Path (Join-Path $front 'dist\*') -DestinationPath $zip

$dep = & aws amplify create-deployment --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch @perfil --region $Region --no-cli-pager --output json | ConvertFrom-Json
Invoke-RestMethod -Method Put -Uri $dep.zipUploadUrl -InFile $zip -ContentType 'application/zip' | Out-Null
& aws amplify start-deployment --app-id $Salidas.AmplifyAppId --branch-name $Salidas.AmplifyBranch --job-id $dep.jobId @perfil --region $Region --no-cli-pager | Out-Null
Remove-Item $zip
Write-Host "Despliegue iniciado (job $($dep.jobId)). URL: $($Salidas.FrontendUrl)" -ForegroundColor Green
Write-Host 'Si la pagina aun no responde, espera 1-2 minutos a que Amplify termine el despliegue.'
