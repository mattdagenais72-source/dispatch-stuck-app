-- Create bids table for driver bidding system
CREATE TABLE public.bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  price NUMERIC NOT NULL,
  eta_minutes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired', 'withdrawn')),
  driver_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  UNIQUE(job_id, driver_id)
);

-- Enable RLS on bids table
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;

-- Drivers can insert their own bids
CREATE POLICY "Drivers can insert their own bids"
ON public.bids
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = driver_id);

-- Drivers can view their own bids
CREATE POLICY "Drivers can view their own bids"
ON public.bids
FOR SELECT
TO authenticated
USING (auth.uid() = driver_id);

-- Drivers can update their own bids
CREATE POLICY "Drivers can update their own bids"
ON public.bids
FOR UPDATE
TO authenticated
USING (auth.uid() = driver_id);

-- Public can view all bids for jobs (for customer to see bids)
CREATE POLICY "Public can view all bids"
ON public.bids
FOR SELECT
USING (true);

-- Dispatchers can view and manage all bids
CREATE POLICY "Dispatchers can manage all bids"
ON public.bids
FOR ALL
TO authenticated
USING (EXISTS (
  SELECT 1 FROM profiles
  WHERE profiles.id = auth.uid()
  AND profiles.role IN ('dispatcher', 'admin')
));

-- Add bidding fields to jobs table
ALTER TABLE public.jobs
ADD COLUMN IF NOT EXISTS bidding_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS bidding_ends_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS winning_bid_id UUID REFERENCES public.bids(id),
ADD COLUMN IF NOT EXISTS max_bid_radius_miles NUMERIC DEFAULT 25;

-- Create function to calculate distance between two points (Haversine formula)
CREATE OR REPLACE FUNCTION public.calculate_distance(
  lat1 NUMERIC,
  lon1 NUMERIC,
  lat2 NUMERIC,
  lon2 NUMERIC
)
RETURNS NUMERIC
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  R NUMERIC := 3959; -- Earth's radius in miles
  dLat NUMERIC;
  dLon NUMERIC;
  a NUMERIC;
  c NUMERIC;
BEGIN
  dLat := radians(lat2 - lat1);
  dLon := radians(lon2 - lon1);
  
  a := sin(dLat/2) * sin(dLat/2) +
       cos(radians(lat1)) * cos(radians(lat2)) *
       sin(dLon/2) * sin(dLon/2);
  
  c := 2 * atan2(sqrt(a), sqrt(1-a));
  
  RETURN R * c;
END;
$$;

-- Create trigger to update bids updated_at
CREATE TRIGGER update_bids_updated_at
  BEFORE UPDATE ON public.bids
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Enable realtime for bids table
ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;

-- Add index for faster queries
CREATE INDEX idx_bids_job_id ON public.bids(job_id);
CREATE INDEX idx_bids_driver_id ON public.bids(driver_id);
CREATE INDEX idx_bids_status ON public.bids(status);
CREATE INDEX idx_jobs_bidding_enabled ON public.jobs(bidding_enabled) WHERE bidding_enabled = true;