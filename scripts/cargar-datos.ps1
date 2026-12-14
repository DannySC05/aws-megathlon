<#
.SYNOPSIS
  Carga el CSV oficial en las tablas y la boveda desplegadas (script tecnico y repetible; no duplica).
.DESCRIPTION
  Usa tus credenciales de AWS CLI (perfil/sesion). Las variables de entorno solo existen en este proceso.
  Despues de la carga, Santa valida el lote en la app (Centro de seguridad) y recien entonces se abre el modo NORMAL.
#>
[CmdletBinding()]
param([string]$AwsProfile = $env:AWS_PROFILE, [string]$Region = 'us-east-1', [string]$Csv)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_salidas.ps1"
$raiz = Split-Path -Parent $PSScriptRoot
if (-not $Csv) { $Csv = Join-Path $raiz 'datos\dataset_navidad_2026.csv' }
if ($AwsProfile) { $env:AWS_PROFILE = $AwsProfile }
$env:AWS_REGION = $Region; $env:AWS_DEFAULT_REGION = $Region
$env:APP_ENV = 'aws'; $env:DATABASE_PROVIDER = 'dynamodb'; $env:STORAGE_PROVIDER = 's3'
$env:TABLE_SOLICITUDES = $Salidas.TablaSolicitudes; $env:TABLE_HISTORIAL = $Salidas.TablaHistorial
$env:TABLE_INCIDENTES = $Salidas.TablaIncidentes; $env:TABLE_PLANES = $Salidas.TablaPlanes
$env:TABLE_APROBACIONES = $Salidas.TablaAprobaciones; $env:TABLE_CONFIGURACION = $Salidas.TablaConfiguracion
$env:BUCKET_BOVEDA = $Salidas.BucketBoveda; $env:BUCKET_OPERATIVO = $Salidas.BucketOperativo
Push-Location (Join-Path $raiz 'backend')
try { npm ci; npm run importar -- $Csv } finally { Pop-Location }
