-- Add 'awaiting_payment' to the job_status enum type
ALTER TYPE job_status ADD VALUE IF NOT EXISTS 'awaiting_payment';