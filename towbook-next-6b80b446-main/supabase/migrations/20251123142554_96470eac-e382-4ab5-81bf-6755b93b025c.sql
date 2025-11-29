-- Drop the problematic trigger temporarily to restore external form functionality
DROP TRIGGER IF EXISTS trigger_pushover_new_job ON jobs;
DROP FUNCTION IF EXISTS notify_pushover_new_job();