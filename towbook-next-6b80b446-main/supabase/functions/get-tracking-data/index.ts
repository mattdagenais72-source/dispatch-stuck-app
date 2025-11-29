import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { trackingToken } = await req.json();
    
    if (!trackingToken) {
      throw new Error('Tracking token is required');
    }

    console.log('Fetching tracking data for token:', trackingToken);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch job data using service role to bypass RLS
    const { data: job, error } = await supabase
      .from('jobs')
      .select('id, customer_name, pickup_location, destination, driver_latitude, driver_longitude, driver_location_updated_at, status')
      .eq('tracking_token', trackingToken)
      .maybeSingle();

    if (error) {
      console.error('Error fetching job:', error);
      throw error;
    }

    if (!job) {
      console.log('No job found for token:', trackingToken);
      return new Response(
        JSON.stringify({ error: 'Job not found' }),
        { 
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    console.log('Job found:', job.id);

    return new Response(
      JSON.stringify({ job }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in get-tracking-data:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
