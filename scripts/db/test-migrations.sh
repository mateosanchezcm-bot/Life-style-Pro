#!/usr/bin/env bash
# Aplica supabase/migrations/*.sql en un Postgres temporal y ejecuta la prueba de RLS.
# Requiere binarios de PostgreSQL (initdb, pg_ctl, psql). No toca ninguna base existente.
# Uso: bash scripts/db/test-migrations.sh
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
pgbin="${PGBIN:-$(dirname "$(command -v initdb 2>/dev/null || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
tmp="$(mktemp -d)"
port="${PGTEST_PORT:-54329}"

run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
[ "$(id -u)" = 0 ] && chown postgres "$tmp"
trap 'run "$pgbin/pg_ctl -D $tmp/data -m immediate stop" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT

run "$pgbin/initdb -D $tmp/data -U postgres -A trust" >/dev/null
run "$pgbin/pg_ctl -D $tmp/data -o '-p $port -k $tmp -c listen_addresses=' -l $tmp/log -w start" >/dev/null

psql_run() { run "$pgbin/psql -X -q -v ON_ERROR_STOP=1 -h $tmp -p $port -U postgres -d postgres -f '$1'"; }

psql_run "$root/scripts/db/supabase_stub.sql"
for f in "$root"/supabase/migrations/*.sql; do
  echo "migración: $(basename "$f")"
  psql_run "$f"
done
psql_run "$root/scripts/db/rls_isolation_test.sql"
