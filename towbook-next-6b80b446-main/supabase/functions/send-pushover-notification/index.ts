import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const PUSHOVER_API_TOKEN = Deno.env.get('PUSHOVER_API_TOKEN');
    const PUSHOVER_USER_KEY = Deno.env.get('PUSHOVER_USER_KEY');
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!PUSHOVER_API_TOKEN || !PUSHOVER_USER_KEY) {
      throw new Error('Pushover credentials not configured');
    }

    const { jobId } = await req.json();
    
    if (!jobId) {
      throw new Error('Job ID is required');
    }

    console.log(`Sending Pushover notification for job: ${jobId}`);

    // Initialize Supabase client
    const supabase = createClient(
      SUPABASE_URL!,
      SUPABASE_SERVICE_ROLE_KEY!
    );

    // Fetch job details
    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      throw new Error(`Failed to fetch job: ${jobError?.message}`);
    }

    console.log(`Job details:`, {
      customer: job.customer_name,
      phone: job.phone,
      service: job.service_type,
      location: job.pickup_location
    });

    // Format notification message
    const message = `🚗 New ${job.service_type?.toUpperCase() || 'SERVICE'} Call

Customer: ${job.customer_name}
Phone: ${job.phone}
Vehicle: ${job.year} ${job.make} ${job.model}
Location: ${job.pickup_location}
${job.destination ? `Destination: ${job.destination}` : ''}
Price: $${job.price}`;

    // Send Pushover notification
    const pushoverResponse = await fetch('https://api.pushover.net/1/messages.json', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        token: PUSHOVER_API_TOKEN,
        user: PUSHOVER_USER_KEY,
        message: message,
        title: `New ${job.service_type || 'Service'} Request`,
        priority: 1, // High priority
        sound: 'persistent', // Persistent sound until acknowledged
      }),
    });

    const pushoverData = await pushoverResponse.json();
    
    if (pushoverData.status !== 1) {
      console.error('Pushover API error:', pushoverData);
      throw new Error(`Pushover notification failed: ${JSON.stringify(pushoverData)}`);
    }

    console.log('Pushover notification sent successfully:', pushoverData);

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Notification sent',
        pushoverResponse: pushoverData 
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );

  } catch (error: any) {
    console.error('Error sending Pushover notification:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
