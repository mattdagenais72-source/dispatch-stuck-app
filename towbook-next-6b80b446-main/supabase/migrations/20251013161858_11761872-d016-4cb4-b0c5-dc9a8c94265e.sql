-- Add distance column to jobs table
ALTER TABLE public.jobs 
ADD COLUMN distance DECIMAL(10, 2);

COMMENT ON COLUMN public.jobs.distance IS 'Distance in miles between pickup and destination';