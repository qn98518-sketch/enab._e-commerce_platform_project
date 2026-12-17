#!/usr/bin/env bash
# Disposable PostgreSQL instance, matching localPool's dedicated test port.
set -euo pipefail
cd "$(dirname "$0")"
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export API_PASSWORD="$(openssl rand -hex 32)"
export ENAB_PRIVATE_KEY="$(openssl rand -hex 32)"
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
docker exec -i "$cid" psql -Xq -v ON_ERROR_STOP=1 -U enab_owner -d enab_local < test/operations/volume.sql
node_modules/.bin/jest --runInBand --testMatch '**/*.integration.ts' "$@"
node_modules/.bin/tsx test/operations/recovery.ts
proof() { docker exec -i "$cid" psql -XqAt -v ON_ERROR_STOP=1 -U enab_owner -d "$1" < test/operations/recovery.sql; }
before=$(proof enab_local)
started=$SECONDS
docker exec "$cid" createdb -U enab_owner enab_restore
docker exec "$cid" pg_dump -Fc -U enab_owner enab_local |
  node_modules/.bin/tsx test/backup-roundtrip.ts |
  docker exec -i "$cid" pg_restore --exit-on-error -U enab_owner -d enab_restore
docker exec "$cid" psql -v ON_ERROR_STOP=1 -U enab_owner -d enab_restore -c \
  'SELECT count(*) AS restored_policies FROM privacy_policies'
after=$(proof enab_restore)
[[ -n "$before" && "$before" == "$after" ]]
echo "Restore and compatibility checks passed in $((SECONDS-started))s"
