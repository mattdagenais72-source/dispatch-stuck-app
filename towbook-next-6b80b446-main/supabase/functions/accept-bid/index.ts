import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import Stripe from "https://esm.sh/stripe@18.5.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { bidId, jobId } = await req.json();
    
    console.log('Accepting bid:', { bidId, jobId });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get the winning bid
    const { data: winningBid, error: bidError } = await supabase
      .from('bids')
      .select('*, profiles(name, phone_number)')
      .eq('id', bidId)
      .single();

    if (bidError || !winningBid) {
      throw new Error('Bid not found');
    }

    // Update the bid to accepted
    const { error: updateBidError } = await supabase
      .from('bids')
      .update({ status: 'accepted' })
      .eq('id', bidId);

    if (updateBidError) throw updateBidError;

    // Reject all other bids for this job
    const { error: rejectError } = await supabase
      .from('bids')
      .update({ status: 'rejected' })
      .eq('job_id', jobId)
      .neq('id', bidId)
      .eq('status', 'pending');

    if (rejectError) {
      console.error('Error rejecting other bids:', rejectError);
    }

    // Update job with winning bid and assigned driver
    const { error: updateJobError } = await supabase
      .from('jobs')
      .update({ 
        winning_bid_id: bidId,
        assigned_driver_id: winningBid.driver_id,
        price: winningBid.price,
        eta_minutes: winningBid.eta_minutes,
        status: 'awaiting_payment',
        bidding_enabled: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', jobId);

    if (updateJobError) throw updateJobError;

    // Get full job details for payment link and notifications
    const { data: job } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    // Create Stripe checkout session
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    let sessionUrl: string | null = null;
    if (stripeKey && job) {
      try {
        const stripe = new Stripe(stripeKey, {
          apiVersion: "2025-08-27.basil",
        });

        const product = await stripe.products.create({
          name: `Towing Service - ${job.customer_name}`,
          description: `${job.year} ${job.make} ${job.model} - From: ${job.pickup_location} To: ${job.destination || 'TBD'}`,
        });

        const price = await stripe.prices.create({
          product: product.id,
          unit_amount: Math.round(winningBid.price * 100),
          currency: 'usd',
        });

        const session = await stripe.checkout.sessions.create({
          line_items: [{ price: price.id, quantity: 1 }],
          mode: 'payment',
          success_url: `${req.headers.get('origin') || Deno.env.get('SUPABASE_URL')?.replace('.supabase.co', '.lovableproject.com') || 'https://stuck-dispatch.lovableproject.com'}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${req.headers.get('origin') || Deno.env.get('SUPABASE_URL')?.replace('.supabase.co', '.lovableproject.com') || 'https://stuck-dispatch.lovableproject.com'}/customer-bids?job=${jobId}`,
          metadata: { job_id: jobId },
        });

        sessionUrl = session.url;

        await supabase
          .from('jobs')
          .update({ 
            stripe_checkout_session_id: session.id,
            stripe_payment_link_id: session.url 
          })
          .eq('id', jobId);

        console.log('Stripe payment link created:', session.url);
      } catch (stripeError) {
        console.error('Error creating Stripe payment link:', stripeError);
      }
    }

    // Driver notification will be sent after payment is confirmed (see check-payment-status)


    // Get the payment URL from the updated job
    const { data: updatedJob } = await supabase
      .from('jobs')
      .select('stripe_payment_link_id')
      .eq('id', jobId)
      .single();

    const paymentUrl = updatedJob?.stripe_payment_link_id || sessionUrl;

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Bid accepted successfully',
        winningBid,
        paymentUrl
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error accepting bid:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
