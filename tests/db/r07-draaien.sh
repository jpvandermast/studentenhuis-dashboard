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

# Twee huisgenoten antwoorden precies tegelijk: allebei moet het lukken (geen "deadlock detected").
q() { docker exec "$NAAM" psql -h 127.0.0.1 -U postgres -qXAt -v ON_ERROR_STOP=1 "$@"; }
q -c "INSERT INTO sd_huisgenoot_accounts(huisgenoot_id, user_id, email) VALUES (p(2), '00000000-0000-0000-0000-0000000000aa', 'b@test')" \
  -c "SELECT maak(20, current_date + 2, ARRAY[1,2,3])" >/dev/null
q -v wie=00000000-0000-0000-0000-0000000000b1 -f /app/tests/db/r07-tegelijk.sql >/dev/null & EEN=$!
q -v wie=00000000-0000-0000-0000-0000000000aa -f /app/tests/db/r07-tegelijk.sql >/dev/null & TWEE=$!
wait $EEN && wait $TWEE || { echo "MISLUKT: tegelijk antwoorden"; exit 1; }
echo " OK twee huisgenoten antwoorden tegelijk"
