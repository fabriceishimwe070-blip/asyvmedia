-- Run after seeding or importing data with explicit integer IDs.
-- Safe to re-run. Keeps SERIAL sequences in sync with the migrated rows.

DO $$
DECLARE
  r record;
  app_tables text[] := ARRAY[
    'organizations','users','posts','likes','dislikes','comments','subscriptions',
    'follows','flower_gifts','watch_history','watch_later','messages','calls',
    'notifications','countries','payment_providers','country_payment_methods',
    'advertisers','advertisement_campaigns','live_streams','creator_monetization',
    'payout_requests','password_resets'
  ];
BEGIN
  FOR r IN
    SELECT t AS table_name, pg_get_serial_sequence(format('public.%I', t), 'id') AS seq
    FROM unnest(app_tables) AS t
  LOOP
    IF r.seq IS NOT NULL THEN
      EXECUTE format(
        'SELECT setval(%L, COALESCE((SELECT MAX(id) FROM public.%I), 1), (SELECT COUNT(*) FROM public.%I) > 0)',
        r.seq, r.table_name, r.table_name
      );
    END IF;
  END LOOP;
END $$;
