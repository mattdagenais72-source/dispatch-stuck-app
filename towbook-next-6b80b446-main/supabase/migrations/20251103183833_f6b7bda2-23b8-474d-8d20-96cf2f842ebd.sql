-- Add deleted_at column to jobs table
ALTER TABLE public.jobs 
ADD COLUMN deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Create index for better query performance on deleted jobs
CREATE INDEX idx_jobs_deleted_at ON public.jobs(deleted_at);

-- Update existing RLS policies to exclude soft-deleted jobs
-- Drop and recreate the dispatcher view policy
DROP POLICY IF EXISTS "Dispatchers can view all jobs" ON public.jobs;
CREATE POLICY "Dispatchers can view all jobs" 
ON public.jobs 
FOR SELECT 
USING (
  deleted_at IS NULL 
  AND EXISTS (
    SELECT 1
    FROM profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
  )
);

-- Drop and recreate the driver view policy
DROP POLICY IF EXISTS "Drivers can view their assigned jobs" ON public.jobs;
CREATE POLICY "Drivers can view their assigned jobs" 
ON public.jobs 
FOR SELECT 
USING (
  deleted_at IS NULL 
  AND assigned_driver_id = auth.uid()
);

-- Add new policy to allow dispatchers/admins to view deleted jobs
CREATE POLICY "Dispatchers can view deleted jobs" 
ON public.jobs 
FOR SELECT 
USING (
  deleted_at IS NOT NULL 
  AND EXISTS (
    SELECT 1
    FROM profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
  )
);

-- Update the delete policy to use soft delete
DROP POLICY IF EXISTS "Dispatchers can delete jobs" ON public.jobs;
CREATE POLICY "Dispatchers can soft delete jobs" 
ON public.jobs 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1
    FROM profiles
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
  )
);

-- Create function to permanently delete jobs older than 30 days
CREATE OR REPLACE FUNCTION public.cleanup_old_deleted_jobs()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM public.jobs
  WHERE deleted_at IS NOT NULL 
    AND deleted_at < (NOW() - INTERVAL '30 days');
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- Add comment explaining the function
COMMENT ON FUNCTION public.cleanup_old_deleted_jobs() IS 'Permanently deletes jobs that were soft-deleted more than 30 days ago';