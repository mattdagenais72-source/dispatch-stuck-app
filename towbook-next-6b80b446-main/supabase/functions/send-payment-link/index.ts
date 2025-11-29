import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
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

function isValidUSPhone(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '');
  // Must be 10 or 11 digits (with country code)
  if (cleaned.length !== 10 && cleaned.length !== 11) return false;
  
  // Extract area code (first 3 digits after country code)
  const areaCode = cleaned.length === 11 ? cleaned.substring(1, 4) : cleaned.substring(0, 3);
  const areaCodeNum = parseInt(areaCode);
  
  // Basic validation: area code can't start with 0 or 1, and must be valid range
  if (areaCodeNum < 200 || areaCodeNum > 999) return false;
  
  return true;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { jobId, method, paymentUrl } = await req.json();
    
    if (!jobId || !method || !paymentUrl) {
      throw new Error('Job ID, method, and payment URL are required');
    }

    console.log('Sending payment link for job:', jobId, 'via', method);

    // Initialize Supabase client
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

    const formatCurrency = (amount: number) => {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
      }).format(amount);
    };

    if (method === 'email') {
      // Send via email using Resend
      const resendApiKey = Deno.env.get('RESEND_API_KEY');
      if (!resendApiKey) {
        throw new Error('Resend API key not configured');
      }

      if (!job.email) {
        throw new Error('No email address available for this customer');
      }

      const emailHtml = `
        <!DOCTYPE html>
        <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background: #2563eb; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
              .content { background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; }
              .button { display: inline-block; background: #2563eb; color: white; padding: 14px 28px; text-decoration: none; border-radius: 6px; margin: 20px 0; font-weight: bold; }
              .details { background: white; padding: 20px; border-radius: 6px; margin: 20px 0; }
              .detail-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #e5e7eb; }
              .label { font-weight: bold; }
              .total { font-size: 24px; color: #2563eb; font-weight: bold; margin-top: 10px; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>Payment Request - Stuck Towing</h1>
              </div>
              <div class="content">
                <p>Hi ${job.customer_name},</p>
                <p><strong>Thank You for booking with STUCK. The following link is for payment, which is required in order to dispatch the driver.</strong></p>
                <p>Your payment for the following service is ready:</p>
                
                <div class="details">
                  <div class="detail-row">
                    <span class="label">Job ID:</span>
                    <span>#${job.id.slice(0, 8)}</span>
                  </div>
                  <div class="detail-row">
                    <span class="label">Vehicle:</span>
                    <span>${job.year} ${job.make} ${job.model}</span>
                  </div>
                  <div class="detail-row">
                    <span class="label">Pickup Location:</span>
                    <span>${job.pickup_location}</span>
                  </div>
                  ${job.destination ? `
                  <div class="detail-row">
                    <span class="label">Destination:</span>
                    <span>${job.destination}</span>
                  </div>
                  ` : ''}
                  <div class="detail-row" style="border-bottom: none;">
                    <span class="label">Amount Due:</span>
                    <span class="total">${formatCurrency(job.price)}</span>
                  </div>
                </div>

                <center>
                  <a href="${paymentUrl}" class="button">Pay Now - ${formatCurrency(job.price)}</a>
                </center>

                <p style="margin-top: 30px; font-size: 14px; color: #6b7280;">
                  Click the button above to securely pay with your credit or debit card. 
                  If you have any questions about this charge, please contact us.
                </p>
              </div>
            </div>
          </body>
        </html>
      `;

      const emailResponse = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Stuck Towing <onboarding@resend.dev>',
          to: [job.email],
          subject: `Payment Request - Job #${job.id.slice(0, 8)}`,
          html: emailHtml,
        }),
      });

      if (!emailResponse.ok) {
        const errorText = await emailResponse.text();
        console.error('Email send failed:', errorText);
        throw new Error('Failed to send email');
      }

      console.log('Payment link email sent successfully');

    } else if (method === 'sms') {
      // Send via SMS using Quo
      const quoApiKey = Deno.env.get('QUO_API_KEY');
      const quoPhoneNumber = Deno.env.get('QUO_PHONE_NUMBER');

      if (!quoApiKey || !quoPhoneNumber) {
        throw new Error('Quo credentials not configured');
      }

      if (!job.phone) {
        throw new Error('No phone number available for this customer');
      }

      // Validate phone number before attempting to send
      if (!isValidUSPhone(job.phone)) {
        const cleaned = job.phone.replace(/\D/g, '');
        throw new Error(`Invalid phone number: ${job.phone} (${cleaned.length} digits). US phone numbers require 10 digits. Please update the customer's phone number in the job details.`);
      }

      const smsText = `Thank You for booking with STUCK. The following link is for payment, which is required in order to dispatch the driver.\n\nJob #${job.id.slice(0, 8)} - ${job.year} ${job.make} ${job.model}\nAmount: ${formatCurrency(job.price)}\n\nPay here: ${paymentUrl}`;

      const formattedTo = formatPhoneNumber(job.phone);
      const formattedFrom = formatPhoneNumber(quoPhoneNumber);

      console.log('Sending SMS with formatted numbers:', { from: formattedFrom, to: formattedTo });

      const smsResponse = await fetch('https://api.openphone.com/v1/messages', {
        method: 'POST',
        headers: {
          'Authorization': `${quoApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: smsText,
          from: formattedFrom,
          to: [formattedTo],
        }),
      });

      const responseText = await smsResponse.text();
      console.log('Quo API response:', responseText);

      if (!smsResponse.ok) {
        console.error('SMS send failed:', responseText);
        // Check if it's an invalid phone number error
        if (responseText.includes('invalid') && responseText.includes('phone')) {
          throw new Error(`Invalid phone number: ${job.phone}. The phone number appears to be invalid. Please verify and update the customer's phone number.`);
        }
        throw new Error(`Failed to send SMS: ${responseText}`);
      }

      const smsResult = JSON.parse(responseText);
      console.log('Payment link SMS sent successfully:', smsResult);

      // Log message in database
      await supabase.from('messages').insert({
        job_id: job.id,
        phone_number: formattedTo,
        message_text: smsText,
        direction: 'outbound',
        justcall_id: smsResult.id?.toString(),
        status: 'sent',
      });
    }

    return new Response(
      JSON.stringify({ success: true }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );

  } catch (error: any) {
    console.error('Error sending payment link:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});