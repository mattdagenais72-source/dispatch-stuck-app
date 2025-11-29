import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const GOOGLE_MAPS_API_KEY = Deno.env.get('GOOGLE_MAPS_API_KEY');
    if (!GOOGLE_MAPS_API_KEY) {
      throw new Error('GOOGLE_MAPS_API_KEY not configured');
    }

    const body = await req.json();
    const action = body.action;

    if (action === 'search') {
      // Places API Autocomplete for address suggestions
      const query = body.query || '';
      
      // Return empty results if query is too short
      if (query.length < 3) {
        return new Response(
          JSON.stringify({ suggestions: [] }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(query)}&types=address&components=country:us&key=${GOOGLE_MAPS_API_KEY}`
      );

      if (!response.ok) {
        throw new Error(`Google Maps API error: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
        console.error('Google Maps API error:', data.status, data.error_message);
        return new Response(
          JSON.stringify({ suggestions: [] }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const suggestions = data.predictions?.map((prediction: any) => ({
        place_name: prediction.description,
        place_id: prediction.place_id,
      })) || [];

      return new Response(
        JSON.stringify({ suggestions }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else if (action === 'geocode') {
      // Geocoding API to get coordinates from place_id
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?place_id=${encodeURIComponent(body.place_id)}&key=${GOOGLE_MAPS_API_KEY}`
      );

      if (!response.ok) {
        throw new Error(`Google Maps API error: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (data.status !== 'OK') {
        throw new Error(`Google Maps API error: ${data.status}`);
      }

      const location = data.results[0]?.geometry?.location;
      
      return new Response(
        JSON.stringify({ 
          latitude: location.lat,
          longitude: location.lng,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else if (action === 'distance') {
      // Distance Matrix API for accurate distance
      const { origin, destination } = body as { origin: string, destination: string };
      
      if (!origin || !destination) {
        return new Response(
          JSON.stringify({ distance_miles: null }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log('Calculating distance:', { origin, destination });

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destination)}&units=imperial&key=${GOOGLE_MAPS_API_KEY}`
      );

      if (!response.ok) {
        console.error('Distance Matrix API request failed:', response.statusText);
        return new Response(
          JSON.stringify({ distance_miles: null }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const data = await response.json();
      console.log('Distance Matrix API response:', data.status);
      
      if (data.status !== 'OK') {
        console.error('Distance Matrix API error:', data.status, data.error_message);
        return new Response(
          JSON.stringify({ distance_miles: null }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const element = data.rows[0]?.elements[0];
      
      if (element?.status === 'OK') {
        const distanceMeters = element.distance.value;
        const distanceMiles = (distanceMeters * 0.000621371).toFixed(2);
        console.log('Distance calculated:', distanceMiles, 'miles');
        
        return new Response(
          JSON.stringify({ distance_miles: parseFloat(distanceMiles) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.error('Distance calculation failed:', element?.status);
      return new Response(
        JSON.stringify({ distance_miles: null }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else if (action === 'directions') {
      // Directions API for route polyline
      const { origin, destination } = body as { origin: string, destination: string };
      
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/directions/json?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&key=${GOOGLE_MAPS_API_KEY}`
      );

      if (!response.ok) {
        throw new Error(`Google Maps API error: ${response.statusText}`);
      }

      const data = await response.json();
      
      if (data.status !== 'OK') {
        throw new Error(`Google Maps API error: ${data.status}`);
      }

      const route = data.routes[0];
      
      return new Response(
        JSON.stringify({ 
          polyline: route.overview_polyline.points,
          bounds: route.bounds,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    throw new Error('Invalid action');
  } catch (error) {
    console.error('Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});
