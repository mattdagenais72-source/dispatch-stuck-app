import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function formatPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) return `+1${cleaned}`;
  if (cleaned.length === 11 && cleaned.startsWith('1')) return `+${cleaned}`;
  if (phone.startsWith('+')) return phone;
  return `+1${cleaned}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { jobId, phoneNumber, customerName, appBaseUrl } = await req.json();
    
    console.log('Requesting location from:', { jobId, phoneNumber, customerName });

    const QUO_API_KEY = Deno.env.get('QUO_API_KEY');
    const QUO_PHONE = Deno.env.get('QUO_PHONE_NUMBER');

    if (!QUO_API_KEY || !QUO_PHONE) {
      throw new Error('Quo API credentials not configured');
    }

    const formattedTo = formatPhoneNumber(phoneNumber);
    const formattedFrom = formatPhoneNumber(QUO_PHONE);

    // Create location sharing link using the app's base URL
    const locationLink = `${appBaseUrl}/share-location/${jobId}`;

    const message = `Hi ${customerName}, we need your exact location for pickup. Please click this link to share your GPS location: ${locationLink}`;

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

    return new Response(
      JSON.stringify({ success: true, message: 'Location request sent' }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error in request-customer-location:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
