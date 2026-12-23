-- Een huisgenoot antwoordt "ja" en houdt de transactie even open. r07-draaien.sh start dit twee keer tegelijk.
-- Variabelen: wie (user_id). Draait alleen in de losse testdatabase, na r07-test.sql.
SELECT set_config('request.jwt.claim.sub', :'wie', false), set_config('request.jwt.claim.role', 'authenticated', false);
BEGIN;
SELECT sd_set_activiteit_aanwezigheid('10000000-0000-0000-0000-000000000020', 'ja');
SELECT pg_sleep(1);
COMMIT;
