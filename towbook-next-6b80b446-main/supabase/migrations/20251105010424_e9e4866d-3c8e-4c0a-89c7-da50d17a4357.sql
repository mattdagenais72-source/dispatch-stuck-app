-- Allow public to view jobs with bidding enabled (for customer bids page)
CREATE POLICY "Public can view jobs with bidding enabled"
ON public.jobs
FOR SELECT
TO public
USING (bidding_enabled = true AND deleted_at IS NULL);

-- Allow public to view all bids (for customer bids page)
CREATE POLICY "Public can view all bids for bidding jobs"
ON public.bids
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1 FROM public.jobs
    WHERE jobs.id = bids.job_id
    AND jobs.bidding_enabled = true
    AND jobs.deleted_at IS NULL
  )
);