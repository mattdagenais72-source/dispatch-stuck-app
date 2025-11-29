-- Add Glympse tracking columns to jobs table
ALTER TABLE public.jobs 
ADD COLUMN IF NOT EXISTS glympse_task_id TEXT,
ADD COLUMN IF NOT EXISTS glympse_invite_code TEXT,
ADD COLUMN IF NOT EXISTS glympse_invite_url TEXT;