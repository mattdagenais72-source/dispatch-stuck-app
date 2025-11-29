import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Format phone number to E.164 format (+1XXXXXXXXXX)
function formatPhoneNumber(phone: string): string {
  // Remove all non-numeric characters
  const cleaned = phone.replace(/\D/g, '');
  
  // If it's 10 digits, add country code
  if (cleaned.length === 10) {
    return `+1${cleaned}`;
  }
  
  // If it's 11 digits and starts with 1, format it
  if (cleaned.length === 11 && cleaned.startsWith('1')) {
    return `+${cleaned}`;
  }
  
  // If it already has the plus, return as is
  if (phone.startsWith('+')) {
    return phone;
  }
  
  // Otherwise, assume it needs +1
  return `+1${cleaned}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { jobId, phoneNumber, message } = await req.json();
    
    console.log('Sending SMS request:', { jobId, phoneNumber, message });

    const QUO_API_KEY = Deno.env.get('QUO_API_KEY');
    const QUO_PHONE = Deno.env.get('QUO_PHONE_NUMBER');

    if (!QUO_API_KEY || !QUO_PHONE) {
      throw new Error('Quo API credentials not configured');
    }

    // Format phone numbers
    const formattedTo = formatPhoneNumber(phoneNumber);
    const formattedFrom = formatPhoneNumber(QUO_PHONE);

    console.log('Formatted numbers:', { from: formattedFrom, to: formattedTo });

    // Send SMS via Quo API
    const quoResponse = await fetch('https://api.openphone.com/v1/messages', {
      method: 'POST',
      headers: {
        'Authorization': `${QUO_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        content: message,
        from: formattedFrom,
        to: [formattedTo],
      }),
    });

    const responseText = await quoResponse.text();
    console.log('Quo API response:', responseText);

    if (!quoResponse.ok) {
      throw new Error(`Quo API error: ${responseText}`);
    }

    const quoData = JSON.parse(responseText);

    // Store message in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: messageData, error: dbError } = await supabase
      .from('messages')
      .insert({
        job_id: jobId,
        phone_number: formattedTo,
        message_text: message,
        direction: 'outbound',
        justcall_id: quoData.id?.toString(),
        status: 'sent',
      })
      .select()
      .single();

    if (dbError) {
      console.error('Database error:', dbError);
      throw dbError;
    }

    console.log('Message saved to database:', messageData);

    return new Response(
      JSON.stringify({ success: true, message: messageData }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in send-sms function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});

