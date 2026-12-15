<#
.SYNOPSIS
  Despliega la pila NORTH POLE en TU cuenta AWS (us-east-1) con tu propio perfil de AWS CLI.
.DESCRIPTION
  1) empaqueta las 6 Lambdas con esbuild, 2) sube los paquetes a un bucket de artefactos,
  3) despliega infraestructura/template.yaml con CloudFormation, 4) guarda las salidas en infraestructura/salidas.json.
  No lee ni guarda credenciales: usa el perfil/sesion de AWS CLI que tu ya tengas configurado.
.EXAMPLE
  .\scripts\desplegar.ps1 -AwsProfile megathlon
#>
[CmdletBinding()]
param(
  [string]$AwsProfile = $env:AWS_PROFILE,
  [string]$Region = 'us-east-1',
  [string]$StackName = 'northpole-megathlon',
  [string]$Runtime = 'nodejs22.x',
  # Correo REAL que recibe las alertas de incidentes (Amazon SNS). Se pide confirmarlo una vez desde el correo de AWS.
  [string]$CorreoAlertas
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$perfil = @(); if ($AwsProfile) { $perfil = @('--profile', $AwsProfile) }

function Invoke-Aws { & aws @args @perfil --region $Region --no-cli-pager; if ($LASTEXITCODE -ne 0) { throw "aws $($args -join ' ') fallo" } }

foreach ($c in 'aws', 'node', 'npm') { if (-not (Get-Command $c -ErrorAction SilentlyContinue)) { throw "Falta '$c' en el PATH." } }
$cuenta = (& aws sts get-caller-identity @perfil --region $Region --query Account --output text)
if ($LASTEXITCODE -ne 0 -or -not $cuenta) { throw 'AWS CLI no tiene una sesion valida. Configura tu perfil (aws configure / aws sso login) y reintenta.' }
Write-Host "Cuenta ...$($cuenta.Substring($cuenta.Length - 4)) - region $Region - pila $StackName" -ForegroundColor Cyan

Write-Host '1/4 Empaquetando Lambdas...' -ForegroundColor Cyan
Push-Location (Join-Path $raiz 'backend')
try { npm ci; if ($LASTEXITCODE) { throw 'npm ci fallo' }; npm run build:lambdas; if ($LASTEXITCODE) { throw 'build:lambdas fallo' } } finally { Pop-Location }

Write-Host '2/4 Bucket de artefactos...' -ForegroundColor Cyan
$bucket = "northpole-artefactos-$cuenta-$Region"
# PowerShell 5.1 convierte el stderr redirigido de un comando nativo en error: se consulta con 'Continue'.
$ErrorActionPreference = 'Continue'
& aws s3api head-bucket --bucket $bucket @perfil --region $Region 2>&1 | Out-Null
$existe = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'
if (-not $existe) { Invoke-Aws s3api create-bucket --bucket $bucket }
# Entre comillas: sin ellas PowerShell convierte el valor con comas en una lista.
Invoke-Aws s3api put-public-access-block --bucket $bucket --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'

Write-Host '3/4 Empaquetando plantilla y desplegando (puede tardar varios minutos)...' -ForegroundColor Cyan
$infra = Join-Path $raiz 'infraestructura'
Invoke-Aws cloudformation package --template-file (Join-Path $infra 'template.yaml') --s3-bucket $bucket --s3-prefix northpole --output-template-file (Join-Path $infra 'packaged.yaml')
$parametros = @("Runtime=$Runtime"); if ($CorreoAlertas) { $parametros += "CorreoAlertas=$CorreoAlertas" }
Invoke-Aws cloudformation deploy --template-file (Join-Path $infra 'packaged.yaml') --stack-name $StackName --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND --parameter-overrides @parametros --no-fail-on-empty-changeset

Write-Host '4/4 Guardando salidas...' -ForegroundColor Cyan
$json = & aws cloudformation describe-stacks --stack-name $StackName @perfil --region $Region --query 'Stacks[0].Outputs' --output json
$salidas = @{}; ($json | ConvertFrom-Json) | ForEach-Object { $salidas[$_.OutputKey] = $_.OutputValue }
$salidas | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $infra 'salidas.json')
$salidas.GetEnumerator() | Sort-Object Name | Format-Table -AutoSize
if ($CorreoAlertas) { Write-Host "Alertas: AWS envio un correo a $CorreoAlertas. Abre 'AWS Notification - Subscription Confirmation' y pulsa Confirm subscription." -ForegroundColor Yellow }
Write-Host 'Siguiente: .\scripts\crear-usuarios-demo.ps1 - .\scripts\cargar-datos.ps1 - .\scripts\publicar-frontend.ps1' -ForegroundColor Green
