-- Drop the existing trigger and function
DROP TRIGGER IF EXISTS trigger_pushover_new_job ON jobs;
DROP FUNCTION IF EXISTS notify_pushover_new_job();

-- Recreate the function with hardcoded URL (public information)
CREATE OR REPLACE FUNCTION notify_pushover_new_job()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only send notification for waiting jobs
  IF NEW.status = 'waiting' THEN
    -- Call edge function asynchronously using pg_net
    -- Using hardcoded URL since it's public information
    PERFORM net.http_post(
      url := 'https://bwjmeikslmlqinjgnoon.supabase.co/functions/v1/send-pushover-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ3am1laWtzbG1scWluamdub29uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAwODYyMDEsImV4cCI6MjA3NTY2MjIwMX0.ECUiQUtanrCPqdxyiGVH8RIH1Y_E-us9N9kAivEh2rE'
      ),
      body := jsonb_build_object(
        'jobId', NEW.id
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Recreate the trigger
CREATE TRIGGER trigger_pushover_new_job
  AFTER INSERT ON jobs
  FOR EACH ROW
  EXECUTE FUNCTION notify_pushover_new_job();