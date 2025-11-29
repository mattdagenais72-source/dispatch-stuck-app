-- Add created_by column to jobs table to track which user created the job
ALTER TABLE public.jobs 
ADD COLUMN created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Add index for better query performance
CREATE INDEX idx_jobs_created_by ON public.jobs(created_by);

-- Update RLS policy to allow users to see all jobs (since this is a dispatcher system)
-- The existing policies already allow this, so no changes needed