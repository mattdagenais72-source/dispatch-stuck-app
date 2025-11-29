-- Add approval_status column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN approval_status text NOT NULL DEFAULT 'pending' 
CHECK (approval_status IN ('pending', 'approved', 'rejected'));

-- Update existing users (except the two admin emails) to approved
UPDATE public.profiles 
SET approval_status = 'approved'
WHERE email IN ('mattdagenais72@gmail.com', 'matt@stuck.solutions');

-- Create function to notify admin of new registration
CREATE OR REPLACE FUNCTION public.notify_admin_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Call edge function to send SMS
  PERFORM net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/notify-admin-registration',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key')
    ),
    body := jsonb_build_object(
      'user_email', NEW.email,
      'user_phone', NEW.phone_number,
      'user_id', NEW.id
    )
  );
  RETURN NEW;
END;
$$;

-- Update handle_new_user to set pending status
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone_number, approval_status)
  VALUES (
    NEW.id, 
    NEW.email,
    NEW.raw_user_meta_data->>'phone_number',
    'pending'
  );
  RETURN NEW;
END;
$$;

-- Create trigger for admin notification
DROP TRIGGER IF EXISTS on_new_user_notify_admin ON public.profiles;
CREATE TRIGGER on_new_user_notify_admin
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  WHEN (NEW.approval_status = 'pending')
  EXECUTE FUNCTION public.notify_admin_new_user();

-- Update RLS policies to check approval status
DROP POLICY IF EXISTS "Dispatchers can view all jobs" ON public.jobs;
CREATE POLICY "Dispatchers can view all jobs"
ON public.jobs
FOR SELECT
USING (
  deleted_at IS NULL 
  AND EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
    AND profiles.approval_status = 'approved'
  )
);

DROP POLICY IF EXISTS "Dispatchers can update all jobs" ON public.jobs;
CREATE POLICY "Dispatchers can update all jobs"
ON public.jobs
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
    AND profiles.approval_status = 'approved'
  )
);

DROP POLICY IF EXISTS "Dispatchers can soft delete jobs" ON public.jobs;
CREATE POLICY "Dispatchers can soft delete jobs"
ON public.jobs
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE profiles.id = auth.uid() 
    AND profiles.role IN ('dispatcher', 'admin')
    AND profiles.approval_status = 'approved'
  )
);
