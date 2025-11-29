import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.75.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('Received webhook from Gravity Forms');
    
    // Get content type to determine how to parse the body
    const contentType = req.headers.get('content-type') || '';
    console.log('Content-Type:', contentType);
    
    let payload: any = {};
    
    // Handle both JSON and form-urlencoded data
    if (contentType.includes('application/json')) {
      payload = await req.json();
    } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      // Convert FormData to an object
      for (const [key, value] of formData.entries()) {
        payload[key] = value;
      }
    } else {
      // Try to parse as text and then as JSON
      const text = await req.text();
      console.log('Raw body:', text);
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          // If not JSON, treat as form data
          const params = new URLSearchParams(text);
          for (const [key, value] of params.entries()) {
            payload[key] = value;
          }
        }
      }
    }
    
    
    console.log('Parsed payload:', JSON.stringify(payload, null, 2));
    console.log('Payload keys:', Object.keys(payload));

    // Map Gravity Forms fields to database columns
    // Gravity Forms sends field IDs as numbers, so we need to handle both numeric IDs and named fields
    const firstName = payload['31.3'] || '';
    const lastName = payload['31.6'] || '';
    const fullName = firstName && lastName ? `${firstName} ${lastName}` : (payload.Account || payload.Name || '');
    
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const pickupLocation = payload['4'] || payload['Tow Source'] || payload.pickup_location || '';
    const destination = payload['Destination'] || payload.destination || '';
    let distanceMiles = parseFloat(payload.Distance || payload.distance || '0');
    let calculatedPrice = parseFloat(payload['48'] || payload['58'] || payload.Balance || payload.Total || '0');

    // Calculate distance if both addresses are provided and distance is 0
    if (pickupLocation && destination && distanceMiles === 0) {
      try {
        const [{ data: pickupSearch, error: pickupErr }, { data: destSearch, error: destErr }] = await Promise.all([
          supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: String(pickupLocation).trim() } }),
          supabase.functions.invoke('mapbox-geocode', { body: { action: 'search', query: String(destination).trim() } }),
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
              // Calculate price: $50 base + $3.50 per mile (if no price provided)
              if (calculatedPrice === 0) {
                calculatedPrice = 50 + (distanceMiles * 3.5);
              }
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
              if (calculatedPrice === 0) {
                calculatedPrice = 50 + (distanceMiles * 3.5);
              }
            }
          }
        }
      } catch (error) {
        console.error('Error calculating distance:', error);
      }
    }

    const jobData = {
      customer_name: fullName,
      phone: payload['32'] || payload.Phone || '',
      email: payload['33'] || payload.Email || '',
      year: payload['42'] || payload['vehicle Year'] || payload.year || '',
      make: payload['56'] || payload['vehicle Make'] || payload.make || '',
      model: payload['55'] || payload['vehicle Model'] || payload.model || '',
      color: payload['54'] || payload['vehicle Color'] || payload.color || '',
      price: calculatedPrice,
      pickup_location: pickupLocation,
      destination: destination,
      distance_miles: distanceMiles,
      in_impound_lot: false,
      been_in_accident: false,
      key_with_vehicle: false,
      customer_with_vehicle: false,
      location_type: payload['13'] || payload['Location Type'] || '',
      notes: payload['35'] || payload.Reason || payload.notes || '',
      credit_card_type: payload['61.4'] || payload['Payment Method'] || '',
      credit_card_last4: payload['61.1'] ? payload['61.1'].slice(-4) : '',
      service_type: payload['Service Type'] || payload.service_type || 'towing',
      status: 'waiting'
    };

    console.log('Mapped job data:', JSON.stringify(jobData, null, 2));


    // Insert job into database
    const { data, error } = await supabase
      .from('jobs')
      .insert([jobData])
      .select();

    if (error) {
      console.error('Error inserting job:', error);
      throw error;
    }

    console.log('Job created successfully:', data);

    // Send Pushover notification (fire-and-forget)
    if (data && data[0]?.id) {
      supabase.functions.invoke('send-pushover-notification', {
        body: { jobId: data[0].id }
      }).catch((error: any) => console.error('Pushover notification failed:', error));
    }

    return new Response(
      JSON.stringify({ success: true, job: data }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200 
      }
    );

  } catch (error) {
    console.error('Error processing webhook:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400 
      }
    );
  }
});