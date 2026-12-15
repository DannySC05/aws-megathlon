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
  if ($Accion -eq 'eliminar') {
    # Como un ataque real: todas las filas en UNA sola llamada (batch-write-item, hasta 25 por lote).
    if ($Ids.Count -gt 25) { throw 'Maximo 25 IDs por ejecucion.' }
    $peticiones = @($Ids | ForEach-Object { @{ DeleteRequest = @{ Key = @{ pk = @{ S = $_ }; sk = @{ S = 'A' } } } } })
    (@{ $tabla = $peticiones } | ConvertTo-Json -Depth 8 -Compress) | Set-Content -Encoding ascii $tmp
    $r = & aws dynamodb batch-write-item --request-items "file://$tmp" @perfil --region $Region --no-cli-pager --output json
    if ($LASTEXITCODE -ne 0) { throw 'Fallo el borrado por lotes.' }
    $pend = ($r | ConvertFrom-Json).UnprocessedItems.$tabla
    if ($pend) { throw "DynamoDB no proceso $(@($pend).Count) borrados; vuelve a ejecutar." }
  } else {
    foreach ($id in $Ids) {
      (@{ pk = @{ S = $id }; sk = @{ S = 'A' } } | ConvertTo-Json -Compress -Depth 5) | Set-Content -Encoding ascii $tmp
      # Valores en archivo: Windows PowerShell 5.1 quita las comillas del JSON pasado como argumento.
      $vals = New-TemporaryFile
      '{":v":{"S":"CARBON"}}' | Set-Content -Encoding ascii $vals
      & aws dynamodb update-item --table-name $tabla --key "file://$tmp" --update-expression 'SET payload.regalo = :v' --expression-attribute-values "file://$vals" @perfil --region $Region --no-cli-pager
      Remove-Item $vals -ErrorAction SilentlyContinue
      if ($LASTEXITCODE -ne 0) { throw "Fallo con $id" }
    }
  }
} finally { Remove-Item $tmp -ErrorAction SilentlyContinue }
Write-Host 'Hecho. La captura (Streams) detecta el cambio en segundos; revisa el Centro de seguridad.' -ForegroundColor Green
