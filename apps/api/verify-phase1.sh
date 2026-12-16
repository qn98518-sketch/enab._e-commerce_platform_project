#!/usr/bin/env bash
# Disposable PostgreSQL instance, matching localPool's dedicated test port.
set -euo pipefail
cd "$(dirname "$0")"
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export API_PASSWORD="$(openssl rand -hex 32)"
export NODE_ENV=test ENAB_FRESH_DB=1 WEB_ORIGIN=http://127.0.0.1:3000
cid=$(docker run --rm -d --tmpfs /var/lib/postgresql/data -p 127.0.0.1:55439:5432 \
  -e POSTGRES_USER=enab_owner -e POSTGRES_DB=enab_local -e POSTGRES_PASSWORD -e API_PASSWORD \
  postgres:17-alpine)
trap 'docker stop --time 2 "$cid" >/dev/null' EXIT
for attempt in {1..60}; do
  if docker exec "$cid" pg_isready -h 127.0.0.1 -U enab_owner -d enab_local >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$cid" psql -v ON_ERROR_STOP=1 -U enab_owner -d enab_local < init.sql
node_modules/.bin/tsx src/database/migrate.ts
node_modules/.bin/jest --runInBand --testMatch '**/*.integration.ts' "$@"
