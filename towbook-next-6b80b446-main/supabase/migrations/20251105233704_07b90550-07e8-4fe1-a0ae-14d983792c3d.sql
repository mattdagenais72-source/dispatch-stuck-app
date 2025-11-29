-- Add service offerings and zip code coverage to profiles table
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS services_offered text[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS covered_zip_codes text[] DEFAULT '{}';

-- Add comment to explain the fields
COMMENT ON COLUMN public.profiles.services_offered IS 'Array of services: towing, lockout, jumpstart, fuel_delivery, tire_change';
COMMENT ON COLUMN public.profiles.covered_zip_codes IS 'Array of zip codes this driver covers';

-- Create index for faster zip code lookups
CREATE INDEX IF NOT EXISTS idx_profiles_covered_zip_codes ON public.profiles USING GIN (covered_zip_codes);