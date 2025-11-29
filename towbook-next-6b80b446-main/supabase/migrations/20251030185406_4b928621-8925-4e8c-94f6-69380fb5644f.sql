-- Add HelloTracks integration columns to jobs table
ALTER TABLE public.jobs 
ADD COLUMN hellotracks_job_id TEXT,
ADD COLUMN hellotracks_sync_enabled BOOLEAN DEFAULT true;

-- Add HelloTracks member ID to profiles for driver tracking
ALTER TABLE public.profiles 
ADD COLUMN hellotracks_member_id TEXT,
ADD COLUMN hellotracks_member_email TEXT;

-- Create index for faster lookups
CREATE INDEX idx_jobs_hellotracks_job_id ON public.jobs(hellotracks_job_id);
CREATE INDEX idx_profiles_hellotracks_member_id ON public.profiles(hellotracks_member_id);

-- Add comment
COMMENT ON COLUMN jobs.hellotracks_job_id IS 'HelloTracks job ID for synced jobs';
COMMENT ON COLUMN jobs.hellotracks_sync_enabled IS 'Whether to sync this job with HelloTracks';
COMMENT ON COLUMN profiles.hellotracks_member_id IS 'HelloTracks member/worker ID';
COMMENT ON COLUMN profiles.hellotracks_member_email IS 'HelloTracks member email for identification';