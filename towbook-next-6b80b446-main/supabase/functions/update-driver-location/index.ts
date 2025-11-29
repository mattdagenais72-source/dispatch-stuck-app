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
    const { latitude, longitude, heading, speed, jobId } = await req.json();
    
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      throw new Error('Unauthorized');
    }

    console.log('Updating driver location:', { driverId: user.id, latitude, longitude, jobId });

    // Insert location history
    const { error: locationError } = await supabase
      .from('driver_locations')
      .insert({
        driver_id: user.id,
        latitude,
        longitude,
        heading: heading || null,
        speed: speed || null,
      });

    if (locationError) {
      console.error('Error inserting driver location:', locationError);
      throw locationError;
    }

    // Update profile with current location
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        current_latitude: latitude,
        current_longitude: longitude,
        location_updated_at: new Date().toISOString(),
        is_available: true, // ensure driver appears online when sending location
      })
      .eq('id', user.id);

    if (profileError) {
      console.error('Error updating profile location:', profileError);
      throw profileError;
    }

    // If jobId provided, update job with driver location
    if (jobId) {
      const { error: jobError } = await supabase
        .from('jobs')
        .update({
          driver_latitude: latitude,
          driver_longitude: longitude,
          driver_location_updated_at: new Date().toISOString(),
        })
        .eq('id', jobId)
        .eq('assigned_driver_id', user.id);

      if (jobError) {
        console.error('Error updating job location:', jobError);
      }
    }

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error updating driver location:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
