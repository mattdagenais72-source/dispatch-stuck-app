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
    const formData = await req.json();
    console.log('Creating bidding job:', formData);

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get client IP for duplicate checking
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0] || 
                     req.headers.get('x-real-ip') || 
                     'unknown';

    // Check for duplicate submissions (within last 5 minutes)
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    
    const { data: recentSubmission } = await supabase
      .from('form_submissions_log')
      .select('id')
      .or(`phone.eq.${formData.phone},email.eq.${formData.email || 'null'},ip_address.eq.${clientIp}`)
      .gte('created_at', fiveMinutesAgo)
      .limit(1)
      .maybeSingle();

    if (recentSubmission) {
      console.log('Duplicate submission detected, rejecting');
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Duplicate submission detected. Please wait a few minutes before submitting again.' 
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

    // Calculate distance
    let distanceMiles = null;
    let calculatedPrice = parseFloat(formData.price) || 0;

    if (formData.pickup_location && formData.destination) {
      try {
        const clientDistance = parseFloat(formData.distance_miles);
        if (!isNaN(clientDistance) && clientDistance > 0) {
          distanceMiles = clientDistance;
        } else {
          const [{ data: pickupSearch, error: pickupErr }, { data: destSearch, error: destErr }] = await Promise.all([
            supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: String(formData.pickup_location).trim() } }),
            supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: String(formData.destination).trim() } }),
          ]);

          if (!pickupErr && !destErr && pickupSearch?.suggestions?.length && destSearch?.suggestions?.length) {
            const pickupCenter = pickupSearch.suggestions[0]?.center;
            const destCenter = destSearch.suggestions[0]?.center;

            if (Array.isArray(pickupCenter) && Array.isArray(destCenter)) {
              const { data: distanceRes, error: distanceErr2 } = await supabase.functions.invoke('mapbox-geocode', {
                body: { action: 'distance', origin: pickupCenter, destination: destCenter }
              });

              if (!distanceErr2 && distanceRes?.distance_miles) {
                distanceMiles = distanceRes.distance_miles;
              } else {
                const toRad = (v: number) => (v * Math.PI) / 180;
                const R = 3959;
                const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
                  const dLat = toRad(lat2 - lat1);
                  const dLon = toRad(lon2 - lon1);
                  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
                  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                  return R * c;
                };
                distanceMiles = parseFloat(haversine(pickupCenter[1], pickupCenter[0], destCenter[1], destCenter[0]).toFixed(2));
              }
            }
          }
        }

        if (distanceMiles) {
          if (!formData.price || calculatedPrice === 0) {
            calculatedPrice = 50 + (distanceMiles * 3.5);
          }
        }
      } catch (error) {
        console.error('Error calculating distance:', error);
      }
    }

    // Get pickup zip code for driver matching
    let pickupZipCode = null;

    if (formData.pickup_location) {
      try {
        const { data: geocodeData, error: geocodeError } = await supabase.functions.invoke('google-maps-geocode', {
          body: {
            action: 'geocode',
            address: formData.pickup_location
          }
        });

        if (!geocodeError && geocodeData) {
          // Extract zip code from address components
          if (geocodeData.address_components) {
            const zipComponent = geocodeData.address_components.find((comp: any) => 
              comp.types.includes('postal_code')
            );
            if (zipComponent) {
              pickupZipCode = zipComponent.short_name;
              console.log('Extracted zip code:', pickupZipCode);
            }
          }
          // Fallback: extract zip from formatted address
          if (!pickupZipCode && geocodeData.formatted_address) {
            const zipMatch = geocodeData.formatted_address.match(/\b\d{5}\b/);
            if (zipMatch) {
              pickupZipCode = zipMatch[0];
              console.log('Extracted zip code from formatted address:', pickupZipCode);
            }
          }
        }
      } catch (error) {
        console.error('Error geocoding pickup location:', error);
      }
    }

    // Set bidding window (10 minutes from now)
    const biddingEndsAt = new Date();
    biddingEndsAt.setMinutes(biddingEndsAt.getMinutes() + 10);
    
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
      notes: formData.notes || null,
      status: 'waiting',
      payment_status: 'unpaid',
      created_by: null,
      bidding_enabled: true,
      bidding_ends_at: biddingEndsAt.toISOString(),
      max_bid_radius_miles: 25,
    };

    console.log('Inserting bidding job:', jobData);

    const { data, error } = await supabase
      .from('jobs')
      .insert(jobData)
      .select()
      .single();

    if (error) {
      console.error('Error inserting job:', error);
      throw error;
    }

    console.log('Bidding job created successfully:', data);

    // Notify drivers based on zip code and service type
    if (pickupZipCode) {
      try {
        await supabase.functions.invoke('notify-nearby-drivers', {
          body: {
            jobId: data.id,
            pickupZipCode,
            serviceType: data.service_type
          }
        });
        console.log('Qualified drivers notified for zip code:', pickupZipCode);
      } catch (notifyError) {
        console.error('Error notifying drivers:', notifyError);
      }
    } else {
      console.warn('No zip code extracted, skipping driver notifications');
    }

    // Generate customer bids page URL
    const bidsUrl = `${req.headers.get('origin') || 'https://bwjmeikslmlqinjgnoon.lovable.app'}/customer-bids?job=${data.id}`;

    // Send SMS notifications to dispatchers
    const phoneNumbers = ['4694690626', '4695846500'];
    const smsMessage = `New job available for bidding: ${data.customer_name}, ${data.year} ${data.make} ${data.model}, Pickup: ${data.pickup_location}`;
    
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
      }
    }

    // Send email notification using Resend
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (resendApiKey) {
      try {
        const emailResponse = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${resendApiKey}`,
          },
          body: JSON.stringify({
            from: 'noreply@dispatcher.stuck.solutions',
            to: ['mattdagenais72@gmail.com'],
            subject: `New Bidding Job: ${data.customer_name}`,
            html: `
              <h2>New Job Available for Bidding</h2>
              <p><strong>Customer:</strong> ${data.customer_name}</p>
              <p><strong>Phone:</strong> ${data.phone}</p>
              <p><strong>Vehicle:</strong> ${data.year} ${data.make} ${data.model} (${data.color})</p>
              <p><strong>Service Type:</strong> ${data.service_type}</p>
              <p><strong>Pickup Location:</strong> ${data.pickup_location}</p>
              ${data.destination ? `<p><strong>Destination:</strong> ${data.destination}</p>` : ''}
              ${data.notes ? `<p><strong>Notes:</strong> ${data.notes}</p>` : ''}
              <p><strong>Bidding ends at:</strong> ${new Date(data.bidding_ends_at).toLocaleString()}</p>
              <p><a href="${bidsUrl}">View Job and Bids</a></p>
            `,
          }),
        });

        if (emailResponse.ok) {
          console.log('Email notification sent successfully to mattdagenais72@gmail.com');
        } else {
          const errorText = await emailResponse.text();
          console.error('Error sending email:', errorText);
        }
      } catch (emailError) {
        console.error('Error sending email notification:', emailError);
      }
    } else {
      console.log('RESEND_API_KEY not configured, skipping email notification');
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        job: data,
        bidsUrl,
        message: 'Job created successfully! Drivers are being notified and you can view bids at the provided URL.'
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (error: any) {
    console.error('Error in create-bidding-job:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      }
    );
  }
});
