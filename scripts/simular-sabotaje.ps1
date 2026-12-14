<#
.SYNOPSIS
  Simula al Grinch: borra o altera registros DIRECTAMENTE en DynamoDB (sin pasar por la API) para demostrar
  la deteccion de incidentes. Solo para tu propio entorno de demostracion.
.EXAMPLE
  .\scripts\simular-sabotaje.ps1 -Accion eliminar -Ids NAV-0002,NAV-0003,NAV-0004 -Confirmar
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateSet('eliminar', 'modificar')][string]$Accion,
  [Parameter(Mandatory)][string[]]$Ids,
  [string]$AwsProfile = $env:AWS_PROFILE,
  [string]$Region = 'us-east-1',
  [switch]$Confirmar
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_salidas.ps1"
$perfil = @(); if ($AwsProfile) { $perfil = @('--profile', $AwsProfile) }
$tabla = $Salidas.TablaSolicitudes
Write-Host "Accion '$Accion' sobre $($Ids -join ', ') en la tabla $tabla" -ForegroundColor Yellow
if (-not $Confirmar) { Write-Host 'Agrega -Confirmar para ejecutarlo.'; return }
$tmp = New-TemporaryFile
try {
  foreach ($id in $Ids) {
    (@{ pk = @{ S = $id }; sk = @{ S = 'A' } } | ConvertTo-Json -Compress -Depth 5) | Set-Content -Encoding ascii $tmp
    if ($Accion -eq 'eliminar') {
      & aws dynamodb delete-item --table-name $tabla --key "file://$tmp" @perfil --region $Region --no-cli-pager
    } else {
      & aws dynamodb update-item --table-name $tabla --key "file://$tmp" --update-expression 'SET payload.regalo = :v' --expression-attribute-values '{":v":{"S":"CARBON"}}' @perfil --region $Region --no-cli-pager
    }
    if ($LASTEXITCODE -ne 0) { throw "Fallo con $id" }
  }
} finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
Write-Host 'Hecho. La captura (Streams) detecta el cambio en segundos; revisa el Centro de seguridad.' -ForegroundColor Green
