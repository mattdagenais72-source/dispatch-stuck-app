-- Add name field to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS name TEXT;