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
    const { jobId, pickupZipCode, serviceType } = await req.json();
    
    console.log('Finding drivers for job:', { jobId, pickupZipCode, serviceType });

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get all available drivers who cover this zip code and offer this service
    const { data: drivers, error: driversError } = await supabase
      .from('profiles')
      .select('id, name, phone_number, covered_zip_codes, services_offered')
      .eq('is_available', true)
      .eq('role', 'driver')
      .not('phone_number', 'is', null)
      .contains('covered_zip_codes', [pickupZipCode]);

    if (driversError) {
      console.error('Error fetching drivers:', driversError);
      throw driversError;
    }

    console.log(`Found ${drivers?.length || 0} drivers covering zip code ${pickupZipCode}`);

    // Filter drivers by service type
    const qualifiedDrivers = drivers?.filter(driver => {
      // If services_offered is empty or null, skip this driver
      if (!driver.services_offered || driver.services_offered.length === 0) {
        console.log(`Driver ${driver.id} has no services configured`);
        return false;
      }

      // Convert service type to match database format
      let serviceKey = serviceType?.toLowerCase();
      if (serviceKey === 'towing') serviceKey = 'towing';
      else if (serviceKey === 'lockout') serviceKey = 'lockout';
      else if (serviceKey === 'jump start') serviceKey = 'jumpstart';
      else if (serviceKey === 'fuel delivery') serviceKey = 'fuel_delivery';
      else if (serviceKey === 'tire change') serviceKey = 'tire_change';

      const offersService = driver.services_offered.includes(serviceKey);
      if (!offersService) {
        console.log(`Driver ${driver.id} does not offer ${serviceKey}`);
      }
      return offersService;
    }) || [];

    console.log(`${qualifiedDrivers.length} qualified drivers for ${serviceType}`);

    // Get job details for notification
    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .select('*')
      .eq('id', jobId)
      .single();

    if (jobError) {
      console.error('Error fetching job:', jobError);
      throw jobError;
    }

    // Send SMS notifications to qualified drivers
    const quoApiKey = Deno.env.get('QUO_API_KEY');
    const quoPhone = Deno.env.get('QUO_PHONE_NUMBER');

    if (quoApiKey && quoPhone && qualifiedDrivers.length > 0) {
      const formatPhone = (phone: string) => {
        const cleaned = phone.replace(/\D/g, '');
        if (cleaned.length === 10) return `+1${cleaned}`;
        if (cleaned.length === 11 && cleaned.startsWith('1')) return `+${cleaned}`;
        if (phone.startsWith('+')) return phone;
        return `+1${cleaned}`;
      };

      const formattedFromPhone = formatPhone(quoPhone);

      for (const driver of qualifiedDrivers) {
        try {
          const formattedDriverPhone = formatPhone(driver.phone_number!);
          const baseUrl = Deno.env.get('SUPABASE_URL')?.replace('.supabase.co', '.lovableproject.com') || 'https://stuck-dispatch.lovableproject.com';
          const bidLink = `${baseUrl}/driver#bidding`;
          const message = `🚨 NEW JOB ALERT! ${job.service_type} needed in your area (${pickupZipCode})\n\n📍 ${job.pickup_location}\n🚗 ${job.year} ${job.make} ${job.model}\n👤 ${job.customer_name}\n\n📱 Open your driver portal to submit a bid:\n${bidLink}`;

          console.log('Sending SMS to driver:', { driverId: driver.id, phone: formattedDriverPhone });

          const response = await fetch('https://api.openphone.com/v1/messages', {
            method: 'POST',
            headers: {
              'Authorization': `${quoApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              content: message,
              from: formattedFromPhone,
              to: [formattedDriverPhone],
            }),
          });

          const responseText = await response.text();
          
          if (response.ok) {
            console.log('SMS sent successfully to driver:', driver.id);
            
            // Save message to database
            await supabase.from('messages').insert({
              job_id: jobId,
              phone_number: driver.phone_number,
              message_text: message,
              direction: 'outbound',
              status: 'sent',
            });
          } else {
            console.error('Failed to send SMS:', { status: response.status, body: responseText });
          }
        } catch (error) {
          console.error('Error sending SMS to driver:', driver.id, error);
        }
      }
    }

    return new Response(
      JSON.stringify({ 
        success: true, 
        qualifiedDriversCount: qualifiedDrivers.length,
        notifiedDrivers: qualifiedDrivers.map(d => ({ id: d.id, name: d.name }))
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error notifying nearby drivers:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    );
  }
});