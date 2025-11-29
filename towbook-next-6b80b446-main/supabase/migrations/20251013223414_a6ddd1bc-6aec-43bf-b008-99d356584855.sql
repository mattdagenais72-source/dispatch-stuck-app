-- Add DELETE policy for jobs table
CREATE POLICY "Allow public delete on jobs" 
ON public.jobs 
FOR DELETE 
USING (true);