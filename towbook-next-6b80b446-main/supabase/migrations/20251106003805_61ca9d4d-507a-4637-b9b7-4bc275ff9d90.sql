-- Fix signup failure by disabling failing notification trigger
-- The trigger calls notify_admin_new_user which depends on pg_net/http_post not available
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE NOT t.tgisinternal
      AND t.tgname = 'on_new_user_notify_admin'
      AND n.nspname = 'public' AND c.relname = 'profiles'
  ) THEN
    DROP TRIGGER on_new_user_notify_admin ON public.profiles;
  END IF;
END $$;