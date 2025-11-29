-- Create enum for job status
CREATE TYPE public.job_status AS ENUM (
  'waiting',
  'dispatched', 
  'enroute',
  'dropped_off',
  'completed',
  'canceled'
);

-- Update any existing invalid statuses to 'waiting'
UPDATE public.jobs 
SET status = 'waiting' 
WHERE status NOT IN ('waiting', 'dispatched', 'enroute', 'dropped_off', 'completed', 'canceled');

-- Drop the default first
ALTER TABLE public.jobs 
ALTER COLUMN status DROP DEFAULT;

-- Change the column type to use the enum
ALTER TABLE public.jobs 
ALTER COLUMN status TYPE public.job_status 
USING status::public.job_status;

-- Set the new default
ALTER TABLE public.jobs 
ALTER COLUMN status SET DEFAULT 'waiting'::public.job_status;