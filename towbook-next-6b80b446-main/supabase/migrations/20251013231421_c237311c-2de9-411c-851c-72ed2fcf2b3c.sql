-- Add service_type column to jobs table
ALTER TABLE public.jobs 
ADD COLUMN service_type text DEFAULT 'towing';

-- Add a comment to document the column
COMMENT ON COLUMN public.jobs.service_type IS 'Type of service: towing, tire_change, etc.';