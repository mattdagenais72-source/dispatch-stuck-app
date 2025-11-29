-- Remove Glympse tracking columns from jobs table
ALTER TABLE public.jobs 
DROP COLUMN IF EXISTS glympse_task_id,
DROP COLUMN IF EXISTS glympse_invite_code,
DROP COLUMN IF EXISTS glympse_invite_url;