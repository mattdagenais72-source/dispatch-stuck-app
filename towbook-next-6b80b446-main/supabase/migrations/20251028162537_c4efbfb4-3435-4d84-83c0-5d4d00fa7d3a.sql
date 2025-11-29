-- Drop ALL existing policies on jobs table
DROP POLICY IF EXISTS "Allow public read" ON public.jobs;
DROP POLICY IF EXISTS "Allow public update" ON public.jobs;
DROP POLICY IF EXISTS "Allow public delete on jobs" ON public.jobs;
DROP POLICY IF EXISTS "Dispatchers can view all jobs" ON public.jobs;
DROP POLICY IF EXISTS "Drivers can view their assigned jobs" ON public.jobs;
DROP POLICY IF EXISTS "Dispatchers can update all jobs" ON public.jobs;
DROP POLICY IF EXISTS "Drivers can update their assigned jobs" ON public.jobs;
DROP POLICY IF EXISTS "Dispatchers can delete jobs" ON public.jobs;

-- Create new secure policies for jobs table

-- Dispatchers and admins can see all jobs
CREATE POLICY "Dispatchers can view all jobs" 
ON public.jobs 
FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
    AND role IN ('dispatcher', 'admin')
  )
);

-- Drivers can only see jobs assigned to them
CREATE POLICY "Drivers can view their assigned jobs" 
ON public.jobs 
FOR SELECT 
USING (
  assigned_driver_id = auth.uid()
);

-- Dispatchers and admins can update all jobs
CREATE POLICY "Dispatchers can update all jobs" 
ON public.jobs 
FOR UPDATE 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
    AND role IN ('dispatcher', 'admin')
  )
);

-- Drivers can update their assigned jobs (for status updates, location, etc)
CREATE POLICY "Drivers can update their assigned jobs" 
ON public.jobs 
FOR UPDATE 
USING (
  assigned_driver_id = auth.uid()
);

-- Only dispatchers and admins can delete jobs
CREATE POLICY "Dispatchers can delete jobs" 
ON public.jobs 
FOR DELETE 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() 
    AND role IN ('dispatcher', 'admin')
  )
);

-- Keep public insert for webhooks (external form submissions)
-- This is already in place as "Allow public insert for webhook"