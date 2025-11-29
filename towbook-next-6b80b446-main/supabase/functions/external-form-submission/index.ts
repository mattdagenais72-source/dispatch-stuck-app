import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const formData = await req.json();
    
    // Get client IP address
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0] || 
                     req.headers.get('x-real-ip') || 
                     'unknown';
    
    console.log('Form submission from IP:', clientIp);
    
    // Check for duplicate submissions within last hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    
    const { data: recentSubmissions, error: checkError } = await supabase
      .from('form_submissions_log')
      .select('*')
      .or(`phone.eq.${formData.phone},email.eq.${formData.email || 'null'},ip_address.eq.${clientIp}`)
      .gte('created_at', oneHourAgo);
    
    if (checkError) {
      console.error('Error checking recent submissions:', checkError);
    }
    
    if (recentSubmissions && recentSubmissions.length > 0) {
      console.log('Duplicate submission detected:', {
        phone: formData.phone,
        email: formData.email,
        ip: clientIp,
        recentCount: recentSubmissions.length
      });
      
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'You have already submitted a request recently. Please wait at least 1 hour before submitting again.' 
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 429,
        }
      );
    }
    
    // Log this submission
    await supabase
      .from('form_submissions_log')
      .insert({
        phone: formData.phone,
        email: formData.email || null,
        ip_address: clientIp
      });
    
    // Check the source of the submission
    const source = formData.source || 'STANDARD';
    let sourceLabel = null;
    
    if (source === 'REG_TOW_PRICE') {
      sourceLabel = 'JOB CREATED BY REG TOW PRICE LINK';
    } else if (source === '50_LOCKOUT') {
      sourceLabel = 'Job Created By 50 Lockout form';
    } else if (source === '50_TOWING') {
      sourceLabel = 'Job Created By 50 Towing form';
    }

    // Calculate distance if both addresses are provided
    let distanceMiles = null;
    let calculatedPrice = 0;
    const isFixedPriceLockout = source === '50_LOCKOUT';
    
    // For lockout service, use fixed price
    if (isFixedPriceLockout) {
      calculatedPrice = 50;
    } else if (formData.price) {
      calculatedPrice = parseFloat(formData.price) || 0;
    }

    if (formData.pickup_location && formData.destination) {
      try {
        // 1) Prefer client-provided distance if available and valid
        const clientDistance = parseFloat(formData.distance_miles);
        if (!isNaN(clientDistance) && clientDistance > 0) {
          distanceMiles = clientDistance;
        } else {
          // 2) Use Mapbox for consistent server-side calculation
          // Geocode pickup
          const { data: pickupSearch, error: pickupErr } = await supabase.functions.invoke('mapbox-geocode', {
            body: { action: 'search', query: String(formData.pickup_location).trim() }
          });
          // Geocode destination
          const { data: destSearch, error: destErr } = await supabase.functions.invoke('mapbox-geocode', {
            body: { action: 'search', query: String(formData.destination).trim() }
          });

          if (!pickupErr && !destErr && pickupSearch?.suggestions?.length && destSearch?.suggestions?.length) {
            const pickupCenter = pickupSearch.suggestions[0]?.center; // [lng, lat]
            const destCenter = destSearch.suggestions[0]?.center;     // [lng, lat]

            if (Array.isArray(pickupCenter) && Array.isArray(destCenter)) {
              // Try Mapbox Directions distance first
              const { data: distanceRes, error: distanceErr2 } = await supabase.functions.invoke('mapbox-geocode', {
                body: { action: 'distance', origin: pickupCenter, destination: destCenter }
              });

              if (!distanceErr2 && distanceRes?.distance_miles) {
                distanceMiles = distanceRes.distance_miles;
              } else {
                // 3) Fallback to Haversine if routing not available
                const haversineMiles = (lat1: number, lon1: number, lat2: number, lon2: number) => {
                  const toRad = (v: number) => (v * Math.PI) / 180;
                  const R = 3959; // miles
                  const dLat = toRad(lat2 - lat1);
                  const dLon = toRad(lon2 - lon1);
                  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
                  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                  return R * c;
                };
                distanceMiles = parseFloat(
                  haversineMiles(pickupCenter[1], pickupCenter[0], destCenter[1], destCenter[0]).toFixed(2)
                );
              }
            }
          } else {
            console.warn('Mapbox geocode failed; pickupErr:', pickupErr, 'destErr:', destErr);
          }
        }

        if (distanceMiles) {
          // Calculate price: $50 base + $3.50 per mile for towing services
          // Skip calculation only for fixed-price services like lockout
          if (!isFixedPriceLockout) {
            calculatedPrice = 50 + (distanceMiles * 3.5);
          }
        }
      } catch (error) {
        console.error('Error calculating distance:', error);
      }
    }

    // Prepend source label to notes if from REG TOW PRICE
    let notes = formData.notes || null;
    if (sourceLabel) {
      notes = sourceLabel + (notes ? `\n\n${notes}` : '');
    }
    
    const jobData = {
      customer_name: formData.customer_name,
      phone: formData.phone,
      email: formData.email || null,
      year: formData.year,
      make: formData.make,
      model: formData.model,
      color: formData.color,
      pickup_location: formData.pickup_location,
      destination: formData.destination || null,
      distance_miles: distanceMiles,
      price: calculatedPrice,
      service_type: formData.service_type || 'towing',
      notes: notes,
      status: 'waiting',
      payment_status: 'unpaid',
      created_by: null,
    };

    console.log('Inserting job from external form:', jobData);

    const { data, error } = await supabase
      .from('jobs')
      .insert(jobData)
      .select()
      .single();

    if (error) {
      console.error('Error inserting job:', error);
      throw error;
    }

    console.log('Job created successfully:', data);

    // Send Pushover notification (fire-and-forget)
    supabase.functions.invoke('send-pushover-notification', {
      body: { jobId: data.id }
    }).catch((error: any) => console.error('Pushover notification failed:', error));

    // Send SMS notifications to both numbers
    const phoneNumbers = ['4694690626', '4695846500'];
    const smsMessage = `New job created: ${data.customer_name}, ${data.year} ${data.make} ${data.model}, Pickup: ${data.pickup_location}`;
    
    for (const phoneNumber of phoneNumbers) {
      try {
        await supabase.functions.invoke('quo-send-sms', {
          body: {
            jobId: data.id,
            phoneNumber: phoneNumber,
            message: smsMessage
          }
        });
        
        console.log(`SMS notification sent successfully to ${phoneNumber}`);
      } catch (smsError) {
        console.error(`Error sending SMS notification to ${phoneNumber}:`, smsError);
        // Don't fail the job creation if SMS fails
      }
    }

    // Create payment link for the job
    let paymentUrl = null;
    try {
      const { data: paymentData, error: paymentError } = await supabase.functions.invoke('create-payment-link', {
        body: { jobId: data.id }
      });

      if (paymentError) {
        console.error('Error creating payment link:', paymentError);
      } else if (paymentData?.url) {
        paymentUrl = paymentData.url;
        console.log('Payment link created:', paymentUrl);
      }
    } catch (paymentError) {
      console.error('Failed to create payment link:', paymentError);
      // Don't fail the job creation if payment link creation fails
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        job: data,
        paymentUrl: paymentUrl
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error('Error in external-form-submission:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
