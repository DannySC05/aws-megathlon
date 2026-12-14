<#
.SYNOPSIS
  Crea tres usuarios de demostracion en Cognito (Santa, Elfo Supervisor, Elfo Operador) y los agrega a sus grupos.
.DESCRIPTION
  Pide los correos y UNA contrasena por consola (SecureString). La contrasena no se guarda en ningun archivo ni
  se imprime. Debe cumplir la politica: 12+ caracteres, mayuscula, minuscula y numero.
#>
[CmdletBinding()]
param([string]$AwsProfile = $env:AWS_PROFILE, [string]$Region = 'us-east-1')
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\_salidas.ps1"
$perfil = @(); if ($AwsProfile) { $perfil = @('--profile', $AwsProfile) }
$pool = $Salidas.UserPoolId

$usuarios = @(
  @{ Rol = 'SANTA'; Etiqueta = 'Santa' },
  @{ Rol = 'ELFO_SUPERVISOR'; Etiqueta = 'Elfo Supervisor' },
  @{ Rol = 'ELFO_OPERADOR'; Etiqueta = 'Elfo Operador' }
)
$segura = Read-Host 'Contrasena para los tres usuarios de demo (no se muestra)' -AsSecureString
$plano = [System.Net.NetworkCredential]::new('', $segura).Password
foreach ($u in $usuarios) {
  $correo = Read-Host "Correo para $($u.Etiqueta)"
  & aws cognito-idp admin-create-user --user-pool-id $pool --username $correo --user-attributes "Name=email,Value=$correo" "Name=email_verified,Value=true" --message-action SUPPRESS @perfil --region $Region --no-cli-pager | Out-Null
  & aws cognito-idp admin-set-user-password --user-pool-id $pool --username $correo --password $plano --permanent @perfil --region $Region --no-cli-pager
  & aws cognito-idp admin-add-user-to-group --user-pool-id $pool --username $correo --group-name $u.Rol @perfil --region $Region --no-cli-pager
  Write-Host "✔ $($u.Etiqueta) → grupo $($u.Rol)" -ForegroundColor Green
}
$plano = $null
