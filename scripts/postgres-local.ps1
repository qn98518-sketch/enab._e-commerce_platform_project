param([ValidateSet('start','stop')][string]$Action='start')
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$dataRoot=Join-Path $projectRoot '.local-postgres'
$pgBin=$env:POSTGRES_BIN
if(-not $pgBin) {
  $installation=Get-ChildItem 'C:\Program Files\PostgreSQL' -Directory | Sort-Object Name -Descending | Select-Object -First 1
  if(-not $installation) { throw 'Install PostgreSQL or set POSTGRES_BIN to its bin directory.' }
  $pgBin=Join-Path $installation.FullName 'bin'
}
$cluster=Join-Path $dataRoot 'data'
if($Action -eq 'stop') {
  & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -m fast stop
  exit $LASTEXITCODE
}
if(-not (Test-Path (Join-Path $cluster 'PG_VERSION'))) {
  New-Item -ItemType Directory -Path $dataRoot -Force | Out-Null
  $adminSecret=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
  $appSecret=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
  $apiEnv=Join-Path $projectRoot 'apps\api\.env'
  if(Test-Path $apiEnv) { throw 'apps/api/.env already exists. Review it before initializing a new local cluster.' }
  $passwordFile=Join-Path $dataRoot 'init-password'
  [IO.File]::WriteAllText($passwordFile,$adminSecret)
  try {
    & (Join-Path $pgBin 'initdb.exe') -D $cluster -U enab_owner --auth=scram-sha-256 --encoding=UTF8 --locale=C --pwfile=$passwordFile
    if($LASTEXITCODE) { throw 'initdb failed' }
  } finally { Remove-Item -LiteralPath $passwordFile -Force }
  $configuration=@"
listen_addresses = '127.0.0.1'
port = 55432
max_connections = 30
shared_buffers = '64MB'
"@
  Add-Content -LiteralPath (Join-Path $cluster 'postgresql.conf') -Value $configuration
  $environment=@"
DATABASE_ADMIN_URL=postgresql://enab_owner:${adminSecret}@127.0.0.1:55432/enab_local
DATABASE_URL=postgresql://enab_app:${appSecret}@127.0.0.1:55432/enab_local
DATABASE_TLS=false
PORT=4000
WEB_ORIGIN=http://localhost:3000
DATABASE_TEST_ONLY=true
"@
  [IO.File]::WriteAllText($apiEnv,$environment)
  [IO.File]::WriteAllText((Join-Path $dataRoot 'bootstrap.sql'),"CREATE ROLE enab_app LOGIN PASSWORD '$appSecret';`nCREATE DATABASE enab_local;")
}
& (Join-Path $pgBin 'pg_ctl.exe') -D $cluster status *> $null
if($LASTEXITCODE -ne 0) {
  & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -l (Join-Path $dataRoot 'server.log') -w start
  if($LASTEXITCODE) { throw 'PostgreSQL startup failed' }
}
$bootstrap=Join-Path $dataRoot 'bootstrap.sql'
if(Test-Path $bootstrap) {
  $envText=[IO.File]::ReadAllText((Join-Path $projectRoot 'apps\api\.env'))
  $connection=($envText -split "`n" | Where-Object { $_ -like 'DATABASE_ADMIN_URL=*' }) -replace '^DATABASE_ADMIN_URL=',''
  $connection=[Uri]$connection.Trim()
  $previousPassword=$env:PGPASSWORD
  try {
    $env:PGPASSWORD=$connection.UserInfo.Split(':')[1]
    & (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p 55432 -U enab_owner -d postgres -v ON_ERROR_STOP=1 -f $bootstrap
    if($LASTEXITCODE) { throw 'Local database bootstrap failed. Review server.log.' }
    Remove-Item -LiteralPath $bootstrap -Force
  } finally { $env:PGPASSWORD=$previousPassword }
}
Write-Output 'Local PostgreSQL ready on 127.0.0.1:55432, database enab_local. Credentials saved in apps/api/.env.'
