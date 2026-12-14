[CmdletBinding()]
param(
  [string]$AwsProfile = $env:AWS_PROFILE,
  [string]$Region = 'us-east-1'
)

$ErrorActionPreference = 'Continue'
$results = [System.Collections.Generic.List[object]]::new()
$available = @{}

foreach ($name in @('git', 'node', 'npm', 'aws', 'sam', 'gh')) {
  $found = [bool](Get-Command $name -ErrorAction SilentlyContinue)
  $available[$name] = $found
  $results.Add([pscustomobject]@{
    Check = $name
    Status = $(if ($found) { 'INSTALADO' } else { 'PENDIENTE' })
    Detail = ''
  })
}

if ($available['node']) {
  $nodeVersion = & node --version
  $results.Add([pscustomobject]@{
    Check = 'Node del proyecto'
    Status = $(if ($nodeVersion -match '^v24\.') { 'OK' } else { 'REVISAR' })
    Detail = "Actual: $nodeVersion. Base del proyecto: 24."
  })
}

if ($available['aws']) {
  $awsArgs = @('sts', 'get-caller-identity', '--region', $Region, '--output', 'json', '--no-cli-pager', '--cli-connect-timeout', '10', '--cli-read-timeout', '10')
  if ($AwsProfile) { $awsArgs += @('--profile', $AwsProfile) }
  $rawIdentity = & aws @awsArgs 2>$null
  $authenticated = $LASTEXITCODE -eq 0
  $identityDetail = 'Identidad no verificada. Revisar perfil/acceso en la terminal local autorizada.'
  if ($authenticated) {
    try {
      $identity = ($rawIdentity -join [Environment]::NewLine) | ConvertFrom-Json -ErrorAction Stop
      $accountSuffix = $identity.Account.Substring($identity.Account.Length - 4)
      $identityDetail = "Cuenta terminada en $accountSuffix; region objetivo $Region. STS no demuestra permisos de despliegue."
    } catch {
      $authenticated = $false
    }
  }
  $results.Add([pscustomobject]@{
    Check = 'Identidad AWS'
    Status = $(if ($authenticated) { 'OK' } else { 'PENDIENTE' })
    Detail = $identityDetail
  })
}

if ($available['gh']) {
  $null = & gh api user --jq '.login' 2>$null
  $githubAuthenticated = $LASTEXITCODE -eq 0
  $results.Add([pscustomobject]@{
    Check = 'Sesion GitHub CLI'
    Status = $(if ($githubAuthenticated) { 'OK' } else { 'PENDIENTE' })
    Detail = 'Necesaria para publicar mediante gh; ejecutar gh auth login en la terminal local.'
  })
}

$results | Format-Table -AutoSize -Wrap
Write-Output 'Comprobacion de lectura. No modifica credenciales ni recursos AWS; no muestra claves.'

if ($results | Where-Object { $_.Status -eq 'PENDIENTE' -or $_.Status -eq 'REVISAR' }) {
  exit 1
}
exit 0
