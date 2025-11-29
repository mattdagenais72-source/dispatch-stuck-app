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
    const payload = await req.json();
    
    console.log('Received Quo webhook');
    console.log('Content-Type:', req.headers.get('content-type'));
    console.log('Webhook payload:', JSON.stringify(payload, null, 2));
    console.log('Webhook payload keys:', Object.keys(payload));

    // Handle Quo webhook payload structure
    // Expected structure: { id, object, apiVersion, createdAt, type, data: { object: {...} } }
    
    // Only process message.received events
    if (payload.type !== 'message.received') {
      console.log('Ignoring non-message.received event:', payload.type);
      return new Response(JSON.stringify({ status: 'ignored', type: payload.type }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const messageData = payload.data?.object;
    
    if (!messageData) {
      console.log('No message data found in payload');
      return new Response(JSON.stringify({ status: 'ignored', reason: 'no_message_data' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Extract SMS data from Quo webhook (support various payload shapes)
    const contactNumber = messageData.from || messageData.sender || messageData.phone; // Sender's phone number
    const rawMessageText = messageData.text ?? messageData.body ?? messageData.message ?? messageData.content?.text ?? '';
    const quoId = messageData.id || payload.id; // Quo message ID
    const direction = messageData.direction || (payload.type === 'message.received' ? 'incoming' : 'outgoing'); // 'incoming' or 'outgoing'
    const messageText = typeof rawMessageText === 'string' ? rawMessageText.trim() : '';

    // Only process incoming messages
    if (direction !== 'incoming') {
      console.log('Ignoring outbound message');
      return new Response(JSON.stringify({ status: 'ignored', direction }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Parsed SMS data:', { contactNumber, messageText, quoId, direction });

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Clean phone number for matching (remove +1, spaces, hyphens, etc.)
    const cleanPhone = (phone: string) => phone.replace(/\D/g, '');
    const cleanedNumber = cleanPhone(contactNumber);

    // Try to match phone number with recent jobs (created in last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    // Create phone number variants for matching
    const phoneVariants = {
      original: contactNumber,
      cleaned: cleanedNumber,
      last10: cleanedNumber.slice(-10), // Last 10 digits
      last7: cleanedNumber.slice(-7),   // Last 7 digits
    };

    console.log('Searching for job with phone variants:', phoneVariants);

    // Search for a matching job using phone number variants
    const { data: jobs, error: jobError } = await supabase
      .from('jobs')
      .select('id, phone, customer_name')
      .gte('created_at', sevenDaysAgo.toISOString())
      .order('created_at', { ascending: false })
      .limit(50);

    if (jobError) {
      console.error('Error fetching jobs:', jobError);
      throw jobError;
    }

    // Find matching job by comparing phone numbers
    let matchedJob = null;
    for (const job of jobs || []) {
      if (!job.phone) continue;
      
      const jobPhone = cleanPhone(job.phone);
      
      // Try exact match first
      if (jobPhone === cleanedNumber) {
        matchedJob = job;
        break;
      }
      
      // Try last 10 digits match
      if (jobPhone.slice(-10) === phoneVariants.last10) {
        matchedJob = job;
        break;
      }
      
      // Try last 7 digits match
      if (jobPhone.slice(-7) === phoneVariants.last7) {
        matchedJob = job;
        break;
      }
    }

    if (!matchedJob) {
      console.log('No matching job found for phone number:', contactNumber);
      return new Response(
        JSON.stringify({ status: 'no_job_found', phone: contactNumber }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    console.log('Found job:', matchedJob.id);

    // Save the message to the database
    const { data: savedMessage, error: messageError } = await supabase
      .from('messages')
      .insert({
        job_id: matchedJob.id,
        phone_number: contactNumber,
        message_text: messageText,
        direction: 'inbound',
        justcall_id: quoId,
        status: 'received',
      })
      .select()
      .single();

    if (messageError) {
      console.error('Error saving message:', messageError);
      throw messageError;
    }

    console.log('Message saved:', JSON.stringify(savedMessage, null, 2));

    return new Response(
      JSON.stringify({ status: 'success', message: savedMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error processing webhook:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
