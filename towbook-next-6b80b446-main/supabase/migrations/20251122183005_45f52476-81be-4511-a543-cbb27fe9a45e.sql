-- Create function to send Pushover notification for new waiting jobs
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
    PERFORM net.http_post(
      url := current_setting('app.settings.supabase_url') || '/functions/v1/send-pushover-notification',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
      ),
      body := jsonb_build_object(
        'jobId', NEW.id
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

-- Create trigger that fires after insert on jobs table
DROP TRIGGER IF EXISTS trigger_pushover_new_job ON jobs;
CREATE TRIGGER trigger_pushover_new_job
  AFTER INSERT ON jobs
  FOR EACH ROW
  EXECUTE FUNCTION notify_pushover_new_job();