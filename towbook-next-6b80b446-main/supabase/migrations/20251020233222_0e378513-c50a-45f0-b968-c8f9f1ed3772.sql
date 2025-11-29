-- Add 'on-site' to the job_status enum
ALTER TYPE job_status ADD VALUE IF NOT EXISTS 'on-site';