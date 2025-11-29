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
    const { jobId, latitude, longitude } = await req.json();
    
    console.log('Updating job location:', { jobId, latitude, longitude });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get current job data
    const { data: job, error: fetchError } = await supabase
      .from('jobs')
      .select('pickup_location')
      .eq('id', jobId)
      .single();

    if (fetchError) {
      throw fetchError;
    }

    // Update pickup location with GPS coordinates
    const updatedLocation = `${job.pickup_location} (GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)})`;

    const { error: updateError } = await supabase
      .from('jobs')
      .update({ 
        pickup_location: updatedLocation,
        updated_at: new Date().toISOString()
      })
      .eq('id', jobId);

    if (updateError) {
      throw updateError;
    }

    console.log('Location updated successfully');

    return new Response(
      JSON.stringify({ success: true, location: updatedLocation }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error updating job location:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
