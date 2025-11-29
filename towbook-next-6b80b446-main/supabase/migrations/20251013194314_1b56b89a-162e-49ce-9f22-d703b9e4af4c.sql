-- Add payment tracking fields to jobs table
ALTER TABLE jobs 
ADD COLUMN IF NOT EXISTS payment_status text DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS stripe_payment_link_id text,
ADD COLUMN IF NOT EXISTS stripe_checkout_session_id text,
ADD COLUMN IF NOT EXISTS paid_at timestamp with time zone;