-- Create emails table to store incoming and outgoing emails
CREATE TABLE public.emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid REFERENCES public.jobs(id) ON DELETE CASCADE,
  from_address text NOT NULL,
  to_address text NOT NULL,
  subject text,
  html_body text,
  text_body text,
  direction text NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  status text DEFAULT 'received',
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.emails ENABLE ROW LEVEL SECURITY;

-- Admins and dispatchers can view all emails
CREATE POLICY "Dispatchers can view all emails"
  ON public.emails
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('dispatcher', 'admin')
      AND profiles.approval_status = 'approved'
    )
  );

-- Admins and dispatchers can insert emails (for sending)
CREATE POLICY "Dispatchers can insert emails"
  ON public.emails
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('dispatcher', 'admin')
      AND profiles.approval_status = 'approved'
    )
  );

-- Admins and dispatchers can update emails (for linking to jobs)
CREATE POLICY "Dispatchers can update emails"
  ON public.emails
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role IN ('dispatcher', 'admin')
      AND profiles.approval_status = 'approved'
    )
  );

-- Public insert for webhook (will be restricted by service key)
CREATE POLICY "Allow webhook to insert emails"
  ON public.emails
  FOR INSERT
  WITH CHECK (true);

-- Create index for faster queries
CREATE INDEX idx_emails_job_id ON public.emails(job_id);
CREATE INDEX idx_emails_direction ON public.emails(direction);
CREATE INDEX idx_emails_created_at ON public.emails(created_at DESC);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.emails;

-- Trigger to update updated_at
CREATE TRIGGER update_emails_updated_at
  BEFORE UPDATE ON public.emails
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();