#!/bin/sh
# Test migration_r07.sql in een losse, tijdelijke Postgres (Docker). Raakt de echte database niet aan.
# Gebruik: sh tests/db/r07-draaien.sh
set -eu
cd "$(dirname "$0")/../.."
NAAM="simba-r07-test-$$"
docker run --rm -d --network none --name "$NAAM" -e POSTGRES_PASSWORD=test -v "$PWD:/app:ro" postgres:16-alpine >/dev/null
trap 'docker rm -f "$NAAM" >/dev/null' EXIT
until docker exec "$NAAM" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 0.5; done
sql() { docker exec "$NAAM" psql -h 127.0.0.1 -U postgres -qX -v ON_ERROR_STOP=1 -f "/app/$1" 2>&1 | { grep -v 'NOTICE' || true; }; }
for f in tests/db/r07-basis.sql supabase/schema.sql supabase/migration_huistaken.sql supabase/migration_ronde_2.sql \
  supabase/migration_r01.sql supabase/migration_r02.sql supabase/migration_r03.sql supabase/migration_r04.sql \
  supabase/migration_r05.sql supabase/migration_fix_agenda_token.sql supabase/migration_agenda_alle_huisgenoten.sql \
  supabase/migration_fix_close_month_rechten.sql supabase/migration_r06.sql supabase/migration_r06_na_live.sql; do
  echo "- $f"; sql "$f"
done
echo "- migration_r07.sql, eerste keer"; sql supabase/migration_r07.sql
echo "- migration_r07.sql, tweede keer"; sql supabase/migration_r07.sql
echo "- migration_fix_close_month_rechten.sql, nog eens erna"; sql supabase/migration_fix_close_month_rechten.sql
UIT=$(sql tests/db/r07-test.sql)
echo "$UIT" | grep -E 'OK|FOUT|ERROR|geslaagd' || true
case "$UIT" in *"Alle controles geslaagd"*) ;; *) echo "MISLUKT"; exit 1 ;; esac
