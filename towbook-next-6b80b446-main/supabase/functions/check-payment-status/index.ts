import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { jobId, sessionId } = await req.json();
    console.log(`Checking payment status - jobId: ${jobId}, sessionId: ${sessionId}`);

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Get job details - support both jobId and sessionId lookups
    let query = supabaseClient
      .from("jobs")
      .select("id, stripe_checkout_session_id, payment_status");
    
    if (jobId) {
      query = query.eq("id", jobId);
    } else if (sessionId) {
      query = query.eq("stripe_checkout_session_id", sessionId);
    } else {
      return new Response(
        JSON.stringify({ error: "Either jobId or sessionId is required" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    const { data: job, error: jobError } = await query.maybeSingle();

    if (jobError) throw jobError;
    if (!job) {
      console.error(`Job not found - jobId: ${jobId}, sessionId: ${sessionId}`);
      return new Response(
        JSON.stringify({ error: "Job not found" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 404 }
      );
    }
    if (!job.stripe_checkout_session_id) {
      return new Response(
        JSON.stringify({ error: "No payment session found" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 }
      );
    }

    // Check payment status in Stripe
    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
      apiVersion: "2025-08-27.basil",
    });

    const session = await stripe.checkout.sessions.retrieve(
      job.stripe_checkout_session_id
    );

    console.log(`Session status: ${session.status}, Payment status: ${session.payment_status}`);

    // Update job if payment is complete
    // Check if session is complete AND payment is paid
    const isPaymentComplete = session.status === "complete" && session.payment_status === "paid";
    
    console.log(`Payment check result:`, { 
      jobId: job.id,
      sessionStatus: session.status,
      paymentStatus: session.payment_status,
      isComplete: isPaymentComplete,
      currentJobPaymentStatus: job.payment_status
    });
    
    if (isPaymentComplete && job.payment_status !== "paid") {
      // Mark job as paid
      const { error: updateError } = await supabaseClient
        .from("jobs")
        .update({
          payment_status: "paid",
          paid_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      if (updateError) throw updateError;
      console.log(`Updated job ${job.id} to paid status`);

      // After marking paid, notify the winning driver
      try {
        console.log(`Starting driver notification process for job ${job.id}`);
        
        // Load job details we need for the message
        const { data: jobDetails, error: jobDetailsError } = await supabaseClient
          .from("jobs")
          .select("id, customer_name, year, make, model, pickup_location, destination, price, winning_bid_id")
          .eq("id", job.id)
          .single();
        
        console.log(`Job details loaded:`, { 
          jobId: job.id, 
          winning_bid_id: jobDetails?.winning_bid_id, 
          error: jobDetailsError 
        });
        
        if (jobDetailsError || !jobDetails?.winning_bid_id) {
          console.error("No winning bid found for job", job.id, jobDetailsError);
        } else {
          const { data: winningBid, error: bidError } = await supabaseClient
            .from("bids")
            .select("*, profiles(name, phone_number)")
            .eq("id", jobDetails.winning_bid_id)
            .single();

          console.log(`Winning bid loaded:`, { 
            bidId: jobDetails.winning_bid_id,
            driverPhone: winningBid?.profiles?.phone_number ? 'Present' : 'Missing',
            error: bidError 
          });

          if (bidError || !winningBid?.profiles?.phone_number) {
            console.error("Unable to load winning bid or driver phone", bidError);
          } else {
            const quoApiKey = Deno.env.get("QUO_API_KEY");
            const quoPhone = Deno.env.get("QUO_PHONE_NUMBER");
            
            console.log(`SMS credentials check:`, { 
              hasApiKey: !!quoApiKey, 
              hasPhone: !!quoPhone 
            });
            
            if (quoApiKey && quoPhone) {
              const formatPhone = (phone: string) => {
                const cleaned = phone.replace(/\D/g, "");
                if (cleaned.length === 10) return `+1${cleaned}`;
                if (cleaned.length === 11 && cleaned.startsWith("1")) return `+${cleaned}`;
                if (phone.startsWith("+")) return phone;
                return `+1${cleaned}`;
              };

              const formattedDriverPhone = formatPhone(winningBid.profiles.phone_number);
              const formattedFromPhone = formatPhone(quoPhone);
              const message = `✅ Payment received. Your bid of $${winningBid.price} is CONFIRMED. Job: ${jobDetails.customer_name}, ${jobDetails.year} ${jobDetails.make} ${jobDetails.model}. Pickup: ${jobDetails.pickup_location}. Check your driver app for details.`;

              console.log(`Sending SMS to driver:`, {
                to: formattedDriverPhone,
                from: formattedFromPhone,
                messagePreview: message.substring(0, 50) + '...'
              });

              const response = await fetch("https://api.openphone.com/v1/messages", {
                method: "POST",
                headers: {
                  Authorization: `${quoApiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  content: message,
                  from: formattedFromPhone,
                  to: [formattedDriverPhone],
                }),
              });

              if (response.ok) {
                const responseData = await response.json();
                console.log("SMS sent successfully:", responseData);
                
                await supabaseClient.from("messages").insert({
                  job_id: job.id,
                  phone_number: winningBid.profiles.phone_number,
                  message_text: message,
                  direction: "outbound",
                  status: "sent",
                });
                console.log("Payment confirmation SMS logged in database");
              } else {
                const errorText = await response.text();
                console.error("Failed to send SMS:", { 
                  status: response.status, 
                  statusText: response.statusText,
                  body: errorText 
                });
              }
            }
          }
        }
      } catch (smsError) {
        console.error("Error sending driver SMS after payment:", smsError);
      }
    }

    return new Response(
      JSON.stringify({
        payment_status: session.payment_status,
        session_status: session.status,
        paid: isPaymentComplete,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 }
    );
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error checking payment status:", errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
    );
  }
});
