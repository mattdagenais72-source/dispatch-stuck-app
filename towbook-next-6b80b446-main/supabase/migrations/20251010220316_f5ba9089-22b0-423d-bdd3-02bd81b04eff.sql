-- Add ETA timer fields to jobs table
ALTER TABLE public.jobs 
ADD COLUMN eta_minutes INTEGER,
ADD COLUMN eta_start_time TIMESTAMP WITH TIME ZONE,
ADD COLUMN eta_is_active BOOLEAN DEFAULT false;