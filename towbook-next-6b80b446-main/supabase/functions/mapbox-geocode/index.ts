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
    const MAPBOX_TOKEN = Deno.env.get('MAPBOX_ACCESS_TOKEN');
    if (!MAPBOX_TOKEN) {
      throw new Error('MAPBOX_ACCESS_TOKEN not configured');
    }

    const body = await req.json();
    const action = body.action;

    console.log('Mapbox geocode request:', { action, query: body.query, origin: body.origin, destination: body.destination });

    if (action === 'search') {
      // Validate query with detailed error messages
      if (!body.query) {
        console.error('No query provided:', body);
        throw new Error('Search query is required');
      }
      
      if (typeof body.query !== 'string') {
        console.error('Invalid query type:', typeof body.query, body);
        throw new Error('Search query must be a string');
      }
      
      const trimmedQuery = body.query.trim();
      if (trimmedQuery === '') {
        console.error('Empty query after trim:', body);
        throw new Error('Search query cannot be empty');
      }

      console.log('Geocoding query:', trimmedQuery);

      // Geocoding search for address suggestions
      const mapboxUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmedQuery)}.json?access_token=${MAPBOX_TOKEN}&types=address,place&limit=5&country=us`;
      console.log('Mapbox URL (token hidden):', mapboxUrl.replace(MAPBOX_TOKEN, 'HIDDEN'));

      const response = await fetch(mapboxUrl);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Mapbox geocoding error:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText
        });
        throw new Error(`Mapbox API error: ${response.statusText} (${response.status})`);
      }

      const data = await response.json();
      
      if (!data.features || data.features.length === 0) {
        console.log('No results found for query:', trimmedQuery);
        return new Response(
          JSON.stringify({ suggestions: [] }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const suggestions = data.features.map((feature: any) => ({
        place_name: feature.place_name,
        center: feature.center, // [longitude, latitude]
      }));

      console.log('Geocoding successful:', suggestions.length, 'results');
      return new Response(
        JSON.stringify({ suggestions }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    } else if (action === 'distance') {
      // Validate coordinates
      const { origin, destination } = body as { origin: [number, number], destination: [number, number] };
      
      if (!origin || !destination || !Array.isArray(origin) || !Array.isArray(destination)) {
        console.error('Invalid coordinates:', { origin, destination });
        throw new Error('Invalid origin or destination coordinates');
      }

      if (origin.length !== 2 || destination.length !== 2) {
        console.error('Invalid coordinate format:', { origin, destination });
        throw new Error('Coordinates must be [longitude, latitude] arrays');
      }

      // Validate coordinate values
      const [originLng, originLat] = origin;
      const [destLng, destLat] = destination;
      
      if (originLng < -180 || originLng > 180 || originLat < -90 || originLat > 90) {
        console.error('Invalid origin coordinates:', origin);
        throw new Error('Invalid origin coordinates');
      }
      
      if (destLng < -180 || destLng > 180 || destLat < -90 || destLat > 90) {
        console.error('Invalid destination coordinates:', destination);
        throw new Error('Invalid destination coordinates');
      }

      console.log('Calculating route:', { origin, destination });

      // Mapbox Directions API for accurate distance and route geometry
      const mapboxUrl = `https://api.mapbox.com/directions/v5/mapbox/driving/${originLng},${originLat};${destLng},${destLat}?access_token=${MAPBOX_TOKEN}&geometries=geojson&overview=full`;
      console.log('Mapbox Directions URL (token hidden):', mapboxUrl.replace(MAPBOX_TOKEN, 'HIDDEN'));

      const response = await fetch(mapboxUrl);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Mapbox directions error:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText
        });
        throw new Error(`Mapbox API error: ${response.statusText} (${response.status})`);
      }

      const data = await response.json();
      
      if (data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        const distanceMeters = route.distance;
        const distanceMiles = (distanceMeters * 0.000621371).toFixed(2);
        
        console.log('Route calculated:', distanceMiles, 'miles');
        
        // Return full route data including geometry for drawing on map
        return new Response(
          JSON.stringify({ 
            routes: [{
              distance: route.distance,
              duration: route.duration,
              geometry: route.geometry
            }],
            distance_miles: parseFloat(distanceMiles)
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      console.log('No routes found');
      return new Response(
        JSON.stringify({ routes: [], distance_miles: 0 }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    throw new Error('Invalid action: must be "search" or "distance"');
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
