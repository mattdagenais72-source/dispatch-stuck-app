import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.75.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { user_email, user_phone, user_id } = await req.json();
    console.log('New user registration:', { user_email, user_phone, user_id });

    const quoApiKey = Deno.env.get('QUO_API_KEY');
    const quoPhone = Deno.env.get('QUO_PHONE_NUMBER');
    const adminPhone = '14694690626'; // Admin phone number

    if (!quoApiKey || !quoPhone) {
      console.error('Missing QUO credentials');
      return new Response(
        JSON.stringify({ error: 'SMS service not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Format phone numbers
    const formatPhone = (phone: string) => {
      const cleaned = phone.replace(/\D/g, '');
      return cleaned.length === 10 ? `+1${cleaned}` : `+${cleaned}`;
    };

    const message = `🔔 NEW USER REGISTRATION\n\nEmail: ${user_email}\nPhone: ${user_phone || 'Not provided'}\n\nApprove in Cloud dashboard to grant access.`;

    console.log('Sending SMS to admin:', adminPhone);

    const response = await fetch('https://api.openphone.com/v1/messages', {
      method: 'POST',
      headers: {
        'Authorization': quoApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: formatPhone(quoPhone),
        to: [formatPhone(adminPhone)],
        content: message,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Failed to send SMS:', errorText);
      return new Response(
        JSON.stringify({ error: 'Failed to send SMS notification' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const responseData = await response.json();
    console.log('SMS sent successfully:', responseData);

    // Log message in database
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    await supabase.from('messages').insert({
      job_id: null,
      phone_number: adminPhone,
      message_text: message,
      direction: 'outbound',
      status: 'sent',
    });

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in notify-admin-registration:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
