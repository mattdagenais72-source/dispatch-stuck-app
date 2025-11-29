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
    const { jobId, driverId } = await req.json();
    
    console.log('Notifying driver:', { jobId, driverId });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get job details
    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (jobError) throw jobError;

    // Get driver phone number
    const { data: driver, error: driverError } = await supabase
      .from('profiles')
      .select('phone_number, email')
      .eq('id', driverId)
      .single();

    if (driverError) throw driverError;

    if (!driver.phone_number) {
      throw new Error('Driver phone number not found');
    }

    // Generate tracking token
    const trackingToken = crypto.randomUUID();
    
    // Update job with tracking token and assigned driver
    const { error: updateError } = await supabase
      .from('jobs')
      .update({ 
        tracking_token: trackingToken,
        assigned_driver_id: driverId,
        updated_at: new Date().toISOString()
      })
      .eq('id', jobId);

    if (updateError) throw updateError;

    // Send SMS notification
    const quoApiKey = Deno.env.get('QUO_API_KEY')!;
    const quoPhone = Deno.env.get('QUO_PHONE_NUMBER')!;

    // Format phone numbers to E.164 format
    const formatPhone = (phone: string) => {
      const cleaned = phone.replace(/\D/g, '');
      if (cleaned.length === 10) return `+1${cleaned}`;
      if (cleaned.length === 11 && cleaned.startsWith('1')) return `+${cleaned}`;
      if (phone.startsWith('+')) return phone;
      return `+1${cleaned}`;
    };

    const formattedDriverPhone = formatPhone(driver.phone_number);
    const formattedFromPhone = formatPhone(quoPhone);

    const message = `New dispatch! Customer: ${job.customer_name}, Vehicle: ${job.year} ${job.make} ${job.model}, Pickup: ${job.pickup_location}. Check your driver app for details.`;

    console.log('Sending SMS:', { from: formattedFromPhone, to: formattedDriverPhone });

    const response = await fetch('https://api.openphone.com/v1/messages', {
      method: 'POST',
      headers: {
        'Authorization': `${quoApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content: message,
        from: formattedFromPhone,
        to: [formattedDriverPhone],
      }),
    });

    const responseText = await response.text();
    console.log('Quo response:', responseText);

    if (!response.ok) {
      console.error('Quo API error:', { status: response.status, body: responseText });
      throw new Error(`Quo API error: ${response.status} - ${responseText}`);
    }

    const smsResult = JSON.parse(responseText);
    console.log('SMS sent:', smsResult);

    // Save message to database
    const { error: messageError } = await supabase
      .from('messages')
      .insert({
        job_id: jobId,
        phone_number: driver.phone_number,
        message_text: message,
        direction: 'outbound',
        justcall_id: smsResult.id?.toString(),
        status: 'sent',
      });

    if (messageError) {
      console.error('Error saving message:', messageError);
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Driver notified successfully',
        trackingToken 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error notifying driver:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
