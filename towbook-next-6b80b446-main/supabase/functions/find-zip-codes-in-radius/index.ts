import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RequestBody {
  address: string;
  radiusMiles: number;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { address, radiusMiles }: RequestBody = await req.json();
    const mapboxToken = Deno.env.get('MAPBOX_ACCESS_TOKEN');

    if (!mapboxToken) {
      throw new Error('Mapbox access token not configured');
    }

    console.log(`Finding zip codes for address: ${address}, radius: ${radiusMiles} miles`);

    // Step 1: Geocode the base address using Mapbox
    const geocodeUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(address)}.json?access_token=${mapboxToken}&types=address,place&country=us&limit=1`;
    const geocodeResponse = await fetch(geocodeUrl);
    const geocodeData = await geocodeResponse.json();

    if (!geocodeData.features || geocodeData.features.length === 0) {
      console.error('Geocoding failed:', geocodeData);
      throw new Error('Could not geocode the address');
    }

    const centerLocation = geocodeData.features[0].center;
    const centerLng = centerLocation[0];
    const centerLat = centerLocation[1];

    console.log(`Center coordinates: ${centerLat}, ${centerLng}`);

    // Step 2: Create a grid of points within the radius and sample for zip codes
    const zipCodesSet = new Set<string>();
    
    // Convert miles to degrees (approximate)
    // 1 degree latitude ≈ 69 miles
    const degreesPerMile = 1 / 69;
    const radiusDegrees = radiusMiles * degreesPerMile;
    
    // Create a grid with spacing of ~3 miles for better coverage
    const gridSpacing = 3 * degreesPerMile;
    const numPoints = Math.ceil((radiusDegrees * 2) / gridSpacing);
    
    console.log(`Creating grid with ${numPoints}x${numPoints} points`);

    // Sample points in a grid pattern
    for (let i = 0; i <= numPoints; i++) {
      for (let j = 0; j <= numPoints; j++) {
        const latOffset = (i * gridSpacing) - radiusDegrees;
        const lngOffset = (j * gridSpacing) - radiusDegrees;
        
        const pointLat = centerLat + latOffset;
        const pointLng = centerLng + lngOffset;
        
        // Check if point is within the radius
        const distance = Math.sqrt(
          Math.pow(latOffset, 2) + Math.pow(lngOffset, 2)
        ) / degreesPerMile;
        
        if (distance <= radiusMiles) {
          // Reverse geocode this point to get zip code using Mapbox
          const reverseGeocodeUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${pointLng},${pointLat}.json?access_token=${mapboxToken}&types=postcode`;
          
          try {
            const reverseResponse = await fetch(reverseGeocodeUrl);
            const reverseData = await reverseResponse.json();
            
            if (reverseData.features && reverseData.features.length > 0) {
              for (const feature of reverseData.features) {
                // Extract zip code from the feature text or context
                const zipCode = feature.text;
                if (zipCode && /^\d{5}$/.test(zipCode)) {
                  zipCodesSet.add(zipCode);
                }
              }
            }
          } catch (error) {
            console.error(`Error reverse geocoding point (${pointLat}, ${pointLng}):`, error);
            // Continue with other points
          }
          
          // Add small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }
    }

    const zipCodes = Array.from(zipCodesSet).sort();
    console.log(`Found ${zipCodes.length} unique zip codes:`, zipCodes);

    return new Response(
      JSON.stringify({ 
        zipCodes,
        centerLat,
        centerLng,
        radiusMiles
      }),
      { 
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    );
  } catch (error) {
    console.error('Error in find-zip-codes-in-radius:', error);
    return new Response(
      JSON.stringify({ 
        error: error instanceof Error ? error.message : 'An unknown error occurred' 
      }),
      { 
        status: 500,
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    );
  }
});
