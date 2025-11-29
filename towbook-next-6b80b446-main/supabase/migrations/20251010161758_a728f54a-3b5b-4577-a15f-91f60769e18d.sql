-- Enable realtime for jobs table so we can listen for new job insertions
ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs;