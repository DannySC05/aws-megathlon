# Lee infraestructura/salidas.json (generado por desplegar.ps1). Uso: . "$PSScriptRoot\_salidas.ps1"
$archivo = Join-Path (Split-Path -Parent $PSScriptRoot) 'infraestructura\salidas.json'
if (-not (Test-Path $archivo)) { throw 'No existe infraestructura\salidas.json. Ejecuta primero .\scripts\desplegar.ps1.' }
$Salidas = Get-Content $archivo -Raw | ConvertFrom-Json
