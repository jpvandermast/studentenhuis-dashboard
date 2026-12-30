#!/bin/sh
# Test migration_r08.sql in een losse, tijdelijke Postgres (Docker). Raakt de echte database niet aan.
# Gebruik: sh tests/db/r08-draaien.sh
set -eu
cd "$(dirname "$0")/../.."
NAAM="simba-r08-test-$$"
docker run --rm -d --network none --name "$NAAM" -e POSTGRES_PASSWORD=test -v "$PWD:/app:ro" postgres:16-alpine >/dev/null
trap 'docker rm -f "$NAAM" >/dev/null' EXIT
until docker exec "$NAAM" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 0.5; done
sql() { docker exec "$NAAM" psql -h 127.0.0.1 -U postgres -qX -v ON_ERROR_STOP=1 -f "/app/$1" 2>&1; }
q() { docker exec "$NAAM" psql -h 127.0.0.1 -U postgres -qXAt -v ON_ERROR_STOP=1 "$@"; }

for f in tests/db/r07-basis.sql supabase/schema.sql supabase/migration_huistaken.sql supabase/migration_ronde_2.sql \
  supabase/migration_r01.sql supabase/migration_r02.sql supabase/migration_r03.sql supabase/migration_r04.sql \
  supabase/migration_r05.sql supabase/migration_fix_agenda_token.sql supabase/migration_agenda_alle_huisgenoten.sql \
  supabase/migration_fix_close_month_rechten.sql supabase/migration_r06.sql supabase/migration_r06_na_live.sql \
  supabase/migration_r07.sql; do
  echo "- $f"; sql "$f" >/dev/null
done

# Voor livegang: zet in oude sd_taak_statussen een gedane taak (lopende week + week ervoor) om eenmalig overzetten te testen
q -c "
DO \$\$
DECLARE
  v_d date := (now() AT TIME ZONE 'Europe/Amsterdam')::date;
  v_m date := v_d + CASE extract(dow FROM v_d)::int WHEN 6 THEN 2 WHEN 0 THEN 1 WHEN 1 THEN 0 WHEN 2 THEN -1 WHEN 3 THEN -2 WHEN 4 THEN -3 WHEN 5 THEN -4 END;
  v_hg uuid[];
BEGIN
  SELECT array_agg(id ORDER BY volgorde ASC) INTO v_hg FROM public.sd_huisgenoten WHERE actief = true;
  INSERT INTO public.sd_taak_statussen (week_maandag, huisgenoot_id, status, bron, afgevinkt_op)
  VALUES (v_m, v_hg[1], 'gedaan', 'telefoon', now()),
         (v_m - 7, v_hg[1], 'gedaan', 'telefoon', now())
  ON CONFLICT DO NOTHING;
END \$\$;
" >/dev/null

echo "- migration_r08.sql, eerste keer"; sql supabase/migration_r08.sql >/dev/null

# Ruil tussen run 1 en run 2: tweede run mag NIETS opnieuw overzetten!
q -c "
DO \$\$
DECLARE
  v_m date := public.sd_r08_startweek();
  v_hg uuid[];
BEGIN
  SELECT array_agg(id ORDER BY volgorde ASC) INTO v_hg FROM public.sd_huisgenoten WHERE actief = true;
  INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id)
  VALUES (v_m, v_hg[1], v_hg[2]);
END \$\$;
" >/dev/null

CNT_VOOR=$(q -c "SELECT COUNT(*) FROM public.sd_taak_beurt_statussen;")
echo "- migration_r08.sql, tweede keer (na ruil)"; sql supabase/migration_r08.sql >/dev/null
CNT_NA=$(q -c "SELECT COUNT(*) FROM public.sd_taak_beurt_statussen;")
if [ "$CNT_VOOR" != "$CNT_NA" ]; then
  echo "MISLUKT: tweede run zette extra rijen over ($CNT_VOOR -> $CNT_NA)"
  exit 1
fi
CNT_PREV=$(q -c "SELECT COUNT(*) FROM public.sd_taak_beurt_statussen WHERE week_maandag < public.sd_r08_startweek();")
if [ "$CNT_PREV" != "0" ]; then
  echo "MISLUKT: week vóór startweek werd overgezet ($CNT_PREV)"
  exit 1
fi
echo " OK eenmalig overzetten (run 1: $CNT_VOOR rijen, run 2 na ruil: $CNT_NA rijen, vorige week: 0)"

# Vergelijk SQL sd_r08_taak_eigenaren met JS rooster-engine.js over 30 weken (met vaste ruil, weekruil en overdracht)
echo "- SQL vs JS rooster-engine (30 weken)"
q -c "
DO \$\$
DECLARE
  v_hg uuid[];
  v_tk uuid;
  v_rv uuid;
  v_start date;
BEGIN
  SELECT start_maandag INTO v_start FROM public.sd_rooster_config WHERE id = 1;
  SELECT array_agg(id ORDER BY volgorde ASC) INTO v_hg FROM public.sd_huisgenoten WHERE actief = true;
  SELECT id INTO v_tk FROM public.sd_huistaken WHERE is_vrij = false ORDER BY volgorde ASC LIMIT 1;
  INSERT INTO public.sd_vaste_ruilen (huisgenoot_a_id, huisgenoot_b_id, vanaf_week, actief)
  VALUES (v_hg[3], v_hg[4], v_start + 21, true);
  INSERT INTO public.sd_taak_ruilen (week_maandag, huisgenoot_a_id, huisgenoot_b_id)
  VALUES (v_start + 35, v_hg[5], v_hg[6]);
  INSERT INTO public.sd_ruilverzoeken (aanvrager_id, ontvanger_id, items, status, is_admin_ruil)
  VALUES (v_hg[1], v_hg[2], '[]'::jsonb, 'goedgekeurd', true) RETURNING id INTO v_rv;
  INSERT INTO public.sd_taak_overdrachten (ruilverzoek_id, week_maandag, taak_id, van_huisgenoot_id, naar_huisgenoot_id)
  VALUES (v_rv, v_start + 42, v_tk,
    (SELECT huisgenoot_id FROM public.sd_r08_taak_eigenaren(v_start + 42) WHERE taak_id = v_tk),
    v_hg[7]);
END \$\$;
" >/dev/null

STATE_JSON=$(q -c "
SELECT jsonb_build_object(
  'config', (SELECT to_jsonb(c) FROM public.sd_rooster_config c WHERE id = 1),
  'taken', (SELECT jsonb_agg(to_jsonb(t) ORDER BY t.volgorde ASC) FROM public.sd_huistaken t),
  'vaste_ruilen', (SELECT COALESCE(jsonb_agg(to_jsonb(v) ORDER BY v.created_at ASC), '[]'::jsonb) FROM public.sd_vaste_ruilen v),
  'week_ruilen', (SELECT COALESCE(jsonb_agg(to_jsonb(r) ORDER BY r.created_at ASC), '[]'::jsonb) FROM public.sd_taak_ruilen r WHERE ongedaan_op IS NULL),
  'overdrachten', (SELECT COALESCE(jsonb_agg(to_jsonb(o) ORDER BY o.created_at ASC), '[]'::jsonb) FROM public.sd_taak_overdrachten o WHERE ongedaan_op IS NULL),
  'sql_weeks', (
    SELECT jsonb_object_agg(wk::text, (
      SELECT jsonb_agg(jsonb_build_object('taak_id', e.taak_id, 'huisgenoot_id', e.huisgenoot_id))
      FROM public.sd_r08_taak_eigenaren(wk) e
    ))
    FROM (
      SELECT (c.start_maandag + (g * 7))::date AS wk
      FROM public.sd_rooster_config c, generate_series(0, 29) g
      WHERE c.id = 1
    ) w
  )
);
")

node -e '
const re = require("./public/js/rooster-engine.js");
const data = JSON.parse(process.argv[1]);
const weeks = Object.keys(data.sql_weeks).sort();
if (weeks.length !== 30) throw new Error("Verwachtte 30 weken, kreeg " + weeks.length);
for (const wk of weeks) {
  const jsRes = re.computeWeekAssignments({
    startMonday: data.config.start_maandag,
    orderIds: data.config.huisgenoot_volgorde,
    taken: data.taken,
    vasteRuilen: data.vaste_ruilen,
    weekRuilen: data.week_ruilen,
    overdrachten: data.overdrachten,
    weekMonday: wk
  });
  const jsPairs = jsRes.assignments.map(a => a.taak.id + ":" + a.huisgenoot_id).sort();
  const sqlPairs = (data.sql_weeks[wk] || []).map(a => a.taak_id + ":" + a.huisgenoot_id).sort();
  if (JSON.stringify(jsPairs) !== JSON.stringify(sqlPairs)) {
    throw new Error("Verschil in week " + wk + ":\nJS=" + JSON.stringify(jsPairs) + "\nSQL=" + JSON.stringify(sqlPairs));
  }
}
console.log(" OK SQL en JS rooster-engine gelijk over alle 30 weken");
' "$STATE_JSON"

# Hoofdtests
echo "- r08-test.sql"
UIT=$(sql tests/db/r08-test.sql || true)
echo "$UIT" | grep -E 'OK|FOUT|ERROR|geslaagd' || echo "$UIT"
case "$UIT" in *"Alle controles geslaagd"*) ;; *) echo "MISLUKT"; exit 1 ;; esac

# Gelijktijdigheidstest 1: turven tijdens een prijswijziging (twee verbindingen)
echo "- Gelijktijdigheid: turven tijdens prijswijziging"
q -c "DELETE FROM sd_maandoverzichten WHERE maand_sleutel = to_char((now() AT TIME ZONE 'Europe/Amsterdam')::date, 'YYYY-MM');" >/dev/null
q -c "
BEGIN;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.sd_r08_wijzig_prijs((SELECT id FROM sd_producten WHERE lower(trim(naam))='bier' LIMIT 1), 61, (now() AT TIME ZONE 'Europe/Amsterdam')::date);
SELECT pg_sleep(0.6);
COMMIT;
" >/dev/null & P1=$!
sleep 0.15
TURF_PRIJS=$(q -c "
SELECT (public.sd_add_turf(
  (SELECT id FROM sd_huisgenoten WHERE actief=true ORDER BY volgorde ASC LIMIT 1),
  (SELECT id FROM sd_producten WHERE lower(trim(naam))='bier' LIMIT 1),
  NULL, NULL, 'tablet'
)->'turf'->>'prijs_centen');
")
wait $P1
if [ "$TURF_PRIJS" != "61" ]; then
  echo "MISLUKT: turf tijdens prijswijziging kreeg $TURF_PRIJS i.p.v. 61"
  exit 1
fi
echo " OK turf tijdens prijswijziging kreeg nieuwe prijs (61 cent)"

# Gelijktijdigheidstest 2: sd_close_month tijdens prijswijziging (geen deadlock, nette serialisatie)
echo "- Gelijktijdigheid: maand afsluiten tijdens prijswijziging"
q -c "
DELETE FROM sd_maandoverzichten WHERE maand_sleutel = to_char((now() AT TIME ZONE 'Europe/Amsterdam')::date, 'YYYY-MM');
BEGIN;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.sd_r08_wijzig_prijs((SELECT id FROM sd_producten WHERE lower(trim(naam))='bier' LIMIT 1), 63, (now() AT TIME ZONE 'Europe/Amsterdam')::date);
SELECT pg_sleep(0.5);
COMMIT;
" >/dev/null & P2=$!
sleep 0.15
q -c "
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SELECT public.sd_close_month(
  extract(year FROM (now() AT TIME ZONE 'Europe/Amsterdam')::date)::int,
  extract(month FROM (now() AT TIME ZONE 'Europe/Amsterdam')::date)::int
);
" >/dev/null & P3=$!
wait $P2 && wait $P3 || { echo "MISLUKT: deadlock/fout bij gelijktijdig afsluiten"; exit 1; }
echo " OK maand afsluiten tijdens prijswijziging verliep zonder deadlock"
echo "ALLES GESLAAGD (r08)"
