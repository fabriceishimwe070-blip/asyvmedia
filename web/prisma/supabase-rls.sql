-- ASYVMEDIA Supabase row-level security bootstrap.
--
-- Run this in the Supabase SQL Editor after prisma/supabase-schema.sql.
-- It is safe to re-run.
--
-- The ASYVMEDIA server uses Prisma with DATABASE_URL (a server-only Postgres
-- role), NOT the anon REST key. RLS policies below therefore only govern
-- direct client/PostgREST access with the public anon key. No privileged
-- administration is performed with the anon key.

DO $$
DECLARE
  table_name text;
  app_tables text[] := ARRAY[
    'organizations','users','posts','likes','dislikes','comments','subscriptions',
    'follows','flower_gifts','watch_history','watch_later','messages','calls',
    'notifications','countries','payment_providers','country_payment_methods',
    'advertisers','advertisement_campaigns','live_streams','live_stream_signals',
    'live_chat_messages','live_stream_viewers','creator_monetization',
    'creator_revenue_events','payout_requests','platform_revenue',
    'financial_audit_logs','password_resets','transcode_jobs','post_renditions',
    'download_subscriptions','download_logs','sessions'
  ];
BEGIN
  FOREACH table_name IN ARRAY app_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', table_name);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Read-only public reference data and public feed/stream rows.
GRANT SELECT ON TABLE public.countries TO anon, authenticated;
GRANT SELECT ON TABLE public.payment_providers TO anon, authenticated;
GRANT SELECT ON TABLE public.country_payment_methods TO anon, authenticated;
GRANT SELECT ON TABLE public.posts TO anon, authenticated;
GRANT SELECT ON TABLE public.live_streams TO anon, authenticated;

DROP POLICY IF EXISTS "public active countries" ON public.countries;
CREATE POLICY "public active countries" ON public.countries
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "public active payment providers" ON public.payment_providers;
CREATE POLICY "public active payment providers" ON public.payment_providers
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "public active payment methods" ON public.country_payment_methods;
CREATE POLICY "public active payment methods" ON public.country_payment_methods
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "public published posts" ON public.posts;
CREATE POLICY "public published posts" ON public.posts
  FOR SELECT TO anon, authenticated USING (visibility = 'published');

DROP POLICY IF EXISTS "public live streams" ON public.live_streams;
CREATE POLICY "public live streams" ON public.live_streams
  FOR SELECT TO anon, authenticated
  USING ((stream_status = 'live' AND moderation_status = 'active') OR is_saved_public = true);

-- Never expose the users table itself: it contains password_hash and session data.
-- This view exposes only fields that are safe for public profile display.
CREATE OR REPLACE VIEW public.app_public_users AS
SELECT
  id,
  name,
  username,
  avatar,
  banner_url,
  bio,
  specialty,
  gear,
  subscribers_count,
  followers_count,
  created_at
FROM public.users;

REVOKE ALL ON TABLE public.app_public_users FROM anon, authenticated;
GRANT SELECT ON TABLE public.app_public_users TO anon, authenticated;

-- All remaining tables intentionally have RLS enabled with no policies:
-- anon/authenticated clients cannot read or write them directly. The server
-- application reaches them only through the server-only Prisma connection.
