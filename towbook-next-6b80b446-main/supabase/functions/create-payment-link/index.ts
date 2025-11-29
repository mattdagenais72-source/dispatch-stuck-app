import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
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
    const { jobId } = await req.json();
    
    if (!jobId) {
      throw new Error('Job ID is required');
    }

    console.log('Creating payment link for job:', jobId);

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

    console.log('Job details:', { id: job.id, price: job.price, customer: job.customer_name });

    // Create Stripe payment link
    const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeSecretKey) {
      throw new Error('Stripe API key not configured');
    }

    // First, create a product and price in Stripe
    const productResponse = await fetch('https://api.stripe.com/v1/products', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        name: `Towing Service - ${job.year} ${job.make} ${job.model}`,
        description: `Job #${job.id.slice(0, 8)} - ${job.pickup_location}${job.destination ? ` to ${job.destination}` : ''}`,
      }),
    });

    if (!productResponse.ok) {
      const errorText = await productResponse.text();
      console.error('Product creation failed:', errorText);
      throw new Error('Failed to create Stripe product');
    }

    const product = await productResponse.json();
    console.log('Created Stripe product:', product.id);

    // Create a price for the product
    const priceInCents = Math.round(job.price * 100);
    const priceResponse = await fetch('https://api.stripe.com/v1/prices', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        product: product.id,
        unit_amount: priceInCents.toString(),
        currency: 'usd',
      }),
    });

    if (!priceResponse.ok) {
      const errorText = await priceResponse.text();
      console.error('Price creation failed:', errorText);
      throw new Error('Failed to create Stripe price');
    }

    const price = await priceResponse.json();
    console.log('Created Stripe price:', price.id);

    // Create checkout session for better payment tracking
    const origin = req.headers.get('origin') || 'https://3a909bf9-d807-4563-bac2-a316e07d7dd9.lovableproject.com';
    const sessionResponse = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        'mode': 'payment',
        'line_items[0][price]': price.id,
        'line_items[0][quantity]': '1',
        'success_url': `${origin}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        'cancel_url': `${origin}/`,
        'metadata[job_id]': job.id,
        'metadata[customer_name]': job.customer_name,
      }),
    });

    if (!sessionResponse.ok) {
      const errorText = await sessionResponse.text();
      console.error('Checkout session creation failed:', errorText);
      throw new Error('Failed to create Stripe checkout session');
    }

    const session = await sessionResponse.json();
    console.log('Created checkout session:', session.url);

    // Shorten URL with short.io
    let finalUrl = session.url;
    const shortIoKey = Deno.env.get('SHORT_IO_API_KEY');
    const shortIoDomain = Deno.env.get('SHORT_IO_DOMAIN');
    
    if (shortIoKey && shortIoDomain) {
      try {
        console.log('Shortening URL with short.io');
        const shortResponse = await fetch('https://api.short.io/links', {
          method: 'POST',
          headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
            'Authorization': shortIoKey,
          },
          body: JSON.stringify({
            allowDuplicates: false,
            originalURL: session.url,
            domain: shortIoDomain,
          }),
        });

        if (shortResponse.ok) {
          const shortData = await shortResponse.json();
          finalUrl = shortData.shortURL;
          console.log('Shortened URL:', finalUrl);
        } else {
          console.error('Short.io error:', await shortResponse.text());
        }
      } catch (shortError) {
        console.error('Error shortening URL:', shortError);
        // Continue with original URL if shortening fails
      }
    }

    // Update job with checkout session ID
    const { error: updateError } = await supabase
      .from('jobs')
      .update({ 
        stripe_checkout_session_id: session.id,
        stripe_payment_link_id: finalUrl,
      })
      .eq('id', jobId);

    if (updateError) {
      console.error('Error updating job:', updateError);
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        url: finalUrl,
        amount: job.price
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );

  } catch (error: any) {
    console.error('Error creating payment link:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});