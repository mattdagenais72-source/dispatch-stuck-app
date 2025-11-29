import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";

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

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function generateReceiptText(job: any): string {
  return `STUCK Towing Receipt

Customer: ${job.customer_name}
Date: ${formatDate(job.created_at)}

Vehicle: ${job.year} ${job.make} ${job.model} (${job.color})

Service Amount: ${formatCurrency(job.price)}

Payment Method: ${job.credit_card_type || 'N/A'}${job.credit_card_last4 ? ` ending in ${job.credit_card_last4}` : ''}

From: ${job.pickup_location}
${job.destination ? `To: ${job.destination}` : ''}

Thank you for choosing STUCK Towing!`;
}

function generateReceiptHTML(job: any): string {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 5px; }
          .content { background-color: #f9fafb; padding: 20px; margin: 20px 0; border-radius: 5px; }
          .row { margin: 10px 0; }
          .label { font-weight: bold; color: #4b5563; }
          .value { color: #111827; }
          .total { font-size: 24px; color: #2563eb; font-weight: bold; margin: 20px 0; }
          .footer { text-align: center; color: #6b7280; margin-top: 20px; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>STUCK Towing Receipt</h1>
        </div>
        <div class="content">
          <div class="row">
            <span class="label">Customer:</span>
            <span class="value">${job.customer_name}</span>
          </div>
          <div class="row">
            <span class="label">Date:</span>
            <span class="value">${formatDate(job.created_at)}</span>
          </div>
          <div class="row">
            <span class="label">Vehicle:</span>
            <span class="value">${job.year} ${job.make} ${job.model} (${job.color})</span>
          </div>
          <div class="row">
            <span class="label">From:</span>
            <span class="value">${job.pickup_location}</span>
          </div>
          ${job.destination ? `
          <div class="row">
            <span class="label">To:</span>
            <span class="value">${job.destination}</span>
          </div>
          ` : ''}
          <div class="row">
            <span class="label">Payment Method:</span>
            <span class="value">${job.credit_card_type || 'N/A'}${job.credit_card_last4 ? ` ending in ${job.credit_card_last4}` : ''}</span>
          </div>
          <div class="total">
            Total: ${formatCurrency(job.price)}
          </div>
        </div>
        <div class="footer">
          <p>Thank you for choosing STUCK Towing!</p>
        </div>
      </body>
    </html>
  `;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { jobId, method } = await req.json();
    
    console.log('Sending receipt:', { jobId, method });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch job details
    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (jobError || !job) {
      throw new Error('Job not found');
    }

    if (method === 'email') {
      if (!job.email) {
        throw new Error('No email address available for this customer');
      }

      const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
      if (!RESEND_API_KEY) {
        throw new Error('Resend API key not configured');
      }

      const resendResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'STUCK Towing <onboarding@resend.dev>',
          to: [job.email],
          subject: 'Your STUCK Towing Receipt',
          html: generateReceiptHTML(job),
        }),
      });

      if (!resendResponse.ok) {
        const errorText = await resendResponse.text();
        throw new Error(`Resend API error: ${errorText}`);
      }

      console.log('Email receipt sent successfully');
      
      return new Response(
        JSON.stringify({ success: true, message: 'Receipt sent via email' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );

    } else if (method === 'sms') {
      if (!job.phone) {
        throw new Error('No phone number available for this customer');
      }

      const QUO_API_KEY = Deno.env.get('QUO_API_KEY');
      const QUO_PHONE = Deno.env.get('QUO_PHONE_NUMBER');

      if (!QUO_API_KEY || !QUO_PHONE) {
        throw new Error('Quo API credentials not configured');
      }

      const formattedTo = formatPhoneNumber(job.phone);
      const formattedFrom = formatPhoneNumber(QUO_PHONE);

      const quoResponse = await fetch('https://api.openphone.com/v1/messages', {
        method: 'POST',
        headers: {
          'Authorization': `${QUO_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: generateReceiptText(job),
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
      await supabase
        .from('messages')
        .insert({
          job_id: jobId,
          phone_number: formattedTo,
          message_text: generateReceiptText(job),
          direction: 'outbound',
          justcall_id: quoData.id?.toString(),
          status: 'sent',
        });

      console.log('SMS receipt sent successfully');

      return new Response(
        JSON.stringify({ success: true, message: 'Receipt sent via SMS' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else {
      throw new Error('Invalid method. Use "email" or "sms"');
    }

  } catch (error) {
    console.error('Error in send-receipt function:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
