-- Allow drivers to view jobs available for bidding
CREATE POLICY "Drivers can view bidding jobs"
ON public.jobs
FOR SELECT
TO authenticated
USING (
  bidding_enabled = true 
  AND deleted_at IS NULL 
  AND assigned_driver_id IS NULL
  AND bidding_ends_at > now()
);