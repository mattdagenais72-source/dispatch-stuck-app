import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { phone } = await req.json();

    if (!phone) {
      return new Response(
        JSON.stringify({ error: 'Phone number is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Clean phone number for lookup (remove all non-digit characters)
    const cleanPhone = phone.replace(/\D/g, '');
    
    // Find job by phone number (try both formats)
    const { data: jobs, error: jobError } = await supabase
      .from('jobs')
      .select('*')
      .or(`phone.ilike.%${cleanPhone}%,phone.eq.${phone}`)
      .in('status', ['dispatched', 'enroute'])
      .order('created_at', { ascending: false })
      .limit(1);

    if (jobError) {
      console.error('Job lookup error:', jobError);
      return new Response(
        JSON.stringify({ error: 'Failed to lookup job' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!jobs || jobs.length === 0) {
      return new Response(
        JSON.stringify({ 
          message: 'No active job found for this number',
          has_job: false 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const job = jobs[0];
    
    // Calculate current ETA if timer is active
    let currentEta = null;
    let etaStatus = 'not_set';
    
    if (job.eta_is_active && job.eta_start_time && job.eta_minutes) {
      const startTime = new Date(job.eta_start_time);
      const now = new Date();
      const elapsedSeconds = Math.floor((now.getTime() - startTime.getTime()) / 1000);
      const totalSeconds = job.eta_minutes * 60;
      const remainingSeconds = totalSeconds - elapsedSeconds;
      
      if (remainingSeconds > 0) {
        const minutes = Math.floor(remainingSeconds / 60);
        const seconds = remainingSeconds % 60;
        currentEta = {
          minutes,
          seconds,
          total_seconds: remainingSeconds,
          formatted: `${minutes} minutes and ${seconds} seconds`
        };
        etaStatus = 'active';
      } else {
        etaStatus = 'expired';
      }
    }

    return new Response(
      JSON.stringify({
        has_job: true,
        job_id: job.id,
        customer_name: job.customer_name,
        status: job.status,
        pickup_location: job.pickup_location,
        destination: job.destination,
        vehicle: `${job.year} ${job.make} ${job.model}`,
        eta: currentEta,
        eta_status: etaStatus,
        message: etaStatus === 'active' && currentEta
          ? `Your driver will arrive in approximately ${currentEta.formatted}`
          : etaStatus === 'expired'
          ? 'Your driver should be arriving shortly'
          : 'No ETA has been set yet for your service'
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in vapi-get-eta:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
