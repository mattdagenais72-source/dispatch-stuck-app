-- Remove overly permissive DELETE policy so clients cannot delete jobs
DROP POLICY IF EXISTS "Allow public delete" ON public.jobs;

-- Note: RLS remains enabled; without a DELETE policy, anonymous clients cannot delete rows.
