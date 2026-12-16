# Run from PowerShell with Docker Desktop and Node 22.
$ErrorActionPreference = "Stop"
$name = "enab-test-" + [guid]::NewGuid().ToString("N")
$previous = @{}
foreach ($key in "NODE_ENV","ENAB_FRESH_DB","POSTGRES_PASSWORD","API_PASSWORD","WEB_ORIGIN") {
  $previous[$key] = [Environment]::GetEnvironmentVariable($key)
}
Push-Location (Join-Path $PSScriptRoot "../apps/api")
try {
  $env:NODE_ENV = "test"
  $env:ENAB_FRESH_DB = "1"
  $env:WEB_ORIGIN = "http://localhost:3000"
  $env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString("N")
  $env:API_PASSWORD = [guid]::NewGuid().ToString("N")
  $mount = "type=bind,source=$((Resolve-Path init.sql).Path),target=/docker-entrypoint-initdb.d/init.sql,readonly"
  docker run -d --rm --name $name --tmpfs /var/lib/postgresql/data --mount $mount -p 127.0.0.1:55439:5432 -e POSTGRES_USER=enab_owner -e POSTGRES_DB=enab_local -e POSTGRES_PASSWORD -e API_PASSWORD postgres:17-alpine
  if ($LASTEXITCODE) { throw "Cannot start temporary database" }
  try {
    for ($attempt=0; $attempt -lt 30; $attempt++) {
      Start-Sleep -Seconds 1
      docker exec $name pg_isready -h 127.0.0.1 -U enab_owner -d enab_local
      if (!$LASTEXITCODE) { break }
    }
    foreach ($step in "db:migrate","db:migrate","shared:verify","shared:migrate","shared:migrate","test:shared","test:db") {
      pnpm.cmd run $step
      if ($LASTEXITCODE) { throw "$step failed" }
    }
  } catch {docker logs $name 2>&1 | Select-String "ERROR:|CONTEXT:" | Select-Object -Last 14;throw} finally { docker stop $name }
} finally {
  Pop-Location
  foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
}
