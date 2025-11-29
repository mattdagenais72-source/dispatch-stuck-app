-- Create function to send approval email via edge function
CREATE OR REPLACE FUNCTION public.notify_driver_approval_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only send notification if approval_status actually changed
  IF OLD.approval_status IS DISTINCT FROM NEW.approval_status THEN
    -- Call edge function to send email
    PERFORM net.http_post(
      url := current_setting('app.settings.supabase_url') || '/functions/v1/send-driver-approval-email',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
      ),
      body := jsonb_build_object(
        'email', NEW.email,
        'name', NEW.name,
        'approval_status', NEW.approval_status
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger on profiles table
DROP TRIGGER IF EXISTS on_driver_approval_status_change ON public.profiles;

CREATE TRIGGER on_driver_approval_status_change
  AFTER UPDATE ON public.profiles
  FOR EACH ROW
  WHEN (OLD.approval_status IS DISTINCT FROM NEW.approval_status)
  EXECUTE FUNCTION public.notify_driver_approval_status();
