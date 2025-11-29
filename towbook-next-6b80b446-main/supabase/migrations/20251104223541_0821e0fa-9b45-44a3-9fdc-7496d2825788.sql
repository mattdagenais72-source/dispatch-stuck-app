-- Create table to track form submissions for rate limiting
CREATE TABLE IF NOT EXISTS public.form_submissions_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(255),
  ip_address VARCHAR(45),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create index for faster lookups
CREATE INDEX idx_form_submissions_phone ON public.form_submissions_log(phone);
CREATE INDEX idx_form_submissions_email ON public.form_submissions_log(email);
CREATE INDEX idx_form_submissions_ip ON public.form_submissions_log(ip_address);
CREATE INDEX idx_form_submissions_created_at ON public.form_submissions_log(created_at);

-- Enable RLS
ALTER TABLE public.form_submissions_log ENABLE ROW LEVEL SECURITY;

-- No public access needed - only edge functions will use this table