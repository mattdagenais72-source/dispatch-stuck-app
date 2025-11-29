-- Enable pg_net extension for HTTP requests
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Update the notify_admin_new_user function to use the correct schema
CREATE OR REPLACE FUNCTION public.notify_admin_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Call edge function to send SMS using pg_net extension
  PERFORM extensions.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/notify-admin-registration',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
    ),
    body := jsonb_build_object(
      'user_email', NEW.email,
      'user_phone', NEW.phone_number,
      'user_id', NEW.id
    )
  );
  RETURN NEW;
END;
$$;