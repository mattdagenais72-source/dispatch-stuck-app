-- Add RLS policy for form_submissions_log table
-- Only admins should be able to view form submissions
CREATE POLICY "Admins can view form submissions"
ON public.form_submissions_log
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);