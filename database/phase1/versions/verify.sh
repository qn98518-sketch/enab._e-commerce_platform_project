#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

# Each path runs in its own temporary database. No network port is published.
work_dir=$(mktemp -d)
container_id=""
cleanup() {
  if [[ -n "$container_id" ]]; then
    docker stop --time 2 "$container_id" >/dev/null
  fi
  rm -rf -- "$work_dir"
}
trap cleanup EXIT
container_id=$(docker run --rm -d --network none   --tmpfs /var/lib/postgresql/data   -e POSTGRES_HOST_AUTH_METHOD=trust   postgres:17-alpine -c listen_addresses=)
ready=false
for attempt in {1..60}; do
  if docker exec "$container_id" sh -c '[ "$(cat /proc/1/comm)" = postgres ] && pg_isready -U postgres' >/dev/null; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "Temporary PostgreSQL did not become ready." >&2
  exit 1
fi
sql() {
  docker exec -i "$container_id" psql -X -v ON_ERROR_STOP=1 -U postgres "$@"
}

sql -d postgres -c 'CREATE DATABASE enab_fresh' >/dev/null
sql -d postgres -c 'CREATE DATABASE enab_upgrade' >/dev/null
sql -d enab_fresh < v2.0/enab_GD1_PostgreSQL_v2.sql > "$work_dir/fresh.log"
sql -d enab_upgrade < v1.0/enab_GD1_PostgreSQL.sql > "$work_dir/v1.log"
sql -d enab_upgrade <<'SQL' >/dev/null
INSERT INTO enab.account (auth_subject, email, display_name)
VALUES ('legacy-catalog-test', 'legacy-catalog-test@example.invalid', 'Legacy account');
SQL
sql -d enab_upgrade < v2.0/enab_GD1_upgrade_v1_to_v2.sql > "$work_dir/upgrade.log"
legacy_count=$(sql -d enab_upgrade -Atc "SELECT count(*) FROM enab.account WHERE auth_subject='legacy-catalog-test' AND email='legacy-catalog-test@example.invalid'")
test "$legacy_count" = 1
for db in enab_fresh enab_upgrade; do
  version=$(sql -d "$db" -Atc 'SELECT version FROM enab.schema_version')
  test "$version" = 2.0
  printf '%s installed version %s\n' "$db" "$version"
  sql -d "$db" -At < metadata.sql > "$work_dir/$db.json"
done
echo "Synthetic account preserved during v1-to-v2 upgrade."
python3 compare.py "$work_dir/enab_fresh.json" "$work_dir/enab_upgrade.json"
