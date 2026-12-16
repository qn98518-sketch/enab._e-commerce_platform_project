#requires -Version 7.2
param(
  [ValidateSet("install","start","stop","check","test")] [string]$Action="check",
  [string]$PgBin="C:\Program Files\PostgreSQL\19\bin"
)
$ErrorActionPreference="Stop"
$dir=Join-Path $env:LOCALAPPDATA "enab\phase1-v2"
$api=Join-Path $PSScriptRoot "..\..\api"
$old=@{}
foreach ($key in "PGHOST","PGPORT","PGUSER","PGPASSWORD","ENAB_SCHEMA_VERSION","ENAB_DATABASE_URL") {
  $old[$key]=[Environment]::GetEnvironmentVariable($key)
}
function Invoke-PhasePg([string]$Program,[string[]]$Options){
  & (Join-Path $PgBin "$Program.exe") @Options
  if($LASTEXITCODE){throw "$Program failed ($LASTEXITCODE)"}
}
function Install-PhaseSchema([string]$Database,[string[]]$Files){
  Invoke-PhasePg createdb @($Database)
  foreach($file in $Files + @("runtime-2.0.sql","contract/verify-2.0.sql")){
    Invoke-PhasePg psql @("-X","-q","-v","ON_ERROR_STOP=1","-d",$Database,"-f",(Join-Path $PSScriptRoot $file))
  }
}
try {
  if($Action -eq "install"){
    if(Test-Path -LiteralPath $dir){throw "Existing cluster directory. Use start or check."}
    New-Item -ItemType Directory -Path $dir | Out-Null
    foreach($name in "owner","runtime"){
      [IO.File]::WriteAllText("$dir\$name.secret",[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)))
    }
    Invoke-PhasePg initdb @("-D","$dir\data","-U","enab_owner","--pwfile=$dir\owner.secret","-A","scram-sha-256","--locale=C","--encoding=UTF8")
  }
  if($Action -eq "stop"){
    Invoke-PhasePg pg_ctl @("-D","$dir\data","-m","fast","-w","stop")
    return
  }
  if($Action -in "install","start"){
    Invoke-PhasePg pg_ctl @("-D","$dir\data","-l","$dir\server.log","-o","-p 55439 -h 127.0.0.1","-w","start")
    if($Action -eq "start"){return}
  }
  $env:PGUSER="enab_owner"
  $env:PGHOST="127.0.0.1"
  $env:PGPORT="55439"
  $pw=[IO.File]::ReadAllText("$dir\runtime.secret")
  if($pw -notmatch '^[0-9A-F]{64}$'){throw "Unexpected runtime credential format"}
  $db="enab_phase1"
  if($Action -in "install","test"){
    $env:PGPASSWORD=[IO.File]::ReadAllText("$dir\owner.secret")
    if($Action -eq "install"){
      "CREATE ROLE enab_runtime LOGIN PASSWORD '$pw';" | & "$PgBin\psql.exe" -X -q -v ON_ERROR_STOP=1 -d postgres
      if($LASTEXITCODE){throw "Could not create runtime role"}
      Install-PhaseSchema $db @("sql/enab_GD1_PostgreSQL_v2.sql")
      $env:PGPASSWORD=$null
    }else{
      $db="enab_upgrade_test"
      $exists=& "$PgBin\psql.exe" -X -At -d postgres -c "SELECT 1 FROM pg_database WHERE datname='enab_upgrade_test'"
      if($LASTEXITCODE){throw "Cannot inspect test database"}
      if(!$exists){Install-PhaseSchema $db @("sql/enab_GD1_PostgreSQL.sql","sql/enab_GD1_upgrade_v1_to_v2.sql")}
    }
  }
  $env:ENAB_SCHEMA_VERSION="2.0"
  $env:ENAB_DATABASE_URL="postgresql://enab_runtime:${pw}@127.0.0.1:55439/$db"
  Push-Location $api
  try{
    & node_modules/.bin/tsx.cmd src/database/phase1/check.ts
    if($LASTEXITCODE){throw "Phase 1 check failed"}
    if($Action -eq "test"){
      & node_modules/.bin/tsx.cmd --test test/phase1/installed-v2.ts
      if($LASTEXITCODE){throw "Integration test failed"}
    }
  }finally{Pop-Location}
}finally{
  foreach($key in $old.Keys){[Environment]::SetEnvironmentVariable($key,$old[$key])}
}
