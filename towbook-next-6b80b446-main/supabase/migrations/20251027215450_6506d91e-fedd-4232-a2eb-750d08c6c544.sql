-- Add driver information to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone_number text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role text DEFAULT 'dispatcher';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_available boolean DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS current_latitude numeric;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS current_longitude numeric;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS location_updated_at timestamp with time zone;

-- Create driver_locations table for tracking
CREATE TABLE IF NOT EXISTS public.driver_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  latitude numeric NOT NULL,
  longitude numeric NOT NULL,
  heading numeric,
  speed numeric,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.driver_locations ENABLE ROW LEVEL SECURITY;

-- RLS policies for driver_locations
CREATE POLICY "Drivers can insert their own location"
  ON public.driver_locations FOR INSERT
  WITH CHECK (auth.uid() = driver_id);

CREATE POLICY "Public can read driver locations"
  ON public.driver_locations FOR SELECT
  USING (true);

-- Enable realtime for driver locations
ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_locations;

-- Add tracking link to jobs table
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS tracking_token text UNIQUE;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS driver_latitude numeric;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS driver_longitude numeric;
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS driver_location_updated_at timestamp with time zone;

-- Update trigger for jobs updated_at
DROP TRIGGER IF EXISTS update_jobs_updated_at ON public.jobs;
CREATE TRIGGER update_jobs_updated_at
  BEFORE UPDATE ON public.jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();