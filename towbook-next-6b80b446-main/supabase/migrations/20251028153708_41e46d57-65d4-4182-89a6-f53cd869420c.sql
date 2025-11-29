-- Add 'appointment' to the job_status enum
ALTER TYPE job_status ADD VALUE IF NOT EXISTS 'appointment';