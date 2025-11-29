-- Create jobs table
CREATE TABLE public.jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  year TEXT NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  color TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  pickup_location TEXT NOT NULL,
  destination TEXT,
  distance_miles DECIMAL(10, 2),
  in_impound_lot BOOLEAN DEFAULT false,
  been_in_accident BOOLEAN DEFAULT false,
  key_with_vehicle BOOLEAN DEFAULT false,
  customer_with_vehicle BOOLEAN DEFAULT false,
  location_type TEXT,
  notes TEXT,
  credit_card_type TEXT,
  credit_card_last4 TEXT,
  status TEXT DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

-- Create policy to allow public inserts (for webhook)
CREATE POLICY "Allow public insert for webhook" 
ON public.jobs 
FOR INSERT 
WITH CHECK (true);

-- Create policy to allow public read
CREATE POLICY "Allow public read" 
ON public.jobs 
FOR SELECT 
USING (true);

-- Create policy to allow public update
CREATE POLICY "Allow public update" 
ON public.jobs 
FOR UPDATE 
USING (true);

-- Create policy to allow public delete
CREATE POLICY "Allow public delete" 
ON public.jobs 
FOR DELETE 
USING (true);

-- Create function to update timestamps
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_jobs_updated_at
BEFORE UPDATE ON public.jobs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();