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
    console.log('Received email webhook');
    
    const payload = await req.json();
    console.log('Email payload:', JSON.stringify(payload, null, 2));

    // Initialize Supabase client with service role key
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Extract email data from Resend webhook
    const { from, to, subject, html, text } = payload;

    // Store email in database
    const { data: email, error: insertError } = await supabase
      .from('emails')
      .insert({
        from_address: from,
        to_address: Array.isArray(to) ? to[0] : to,
        subject: subject || '(No Subject)',
        html_body: html,
        text_body: text,
        direction: 'inbound',
        status: 'received',
      })
      .select()
      .single();

    if (insertError) {
      console.error('Error storing email:', insertError);
      throw insertError;
    }

    console.log('Email stored successfully:', email.id);

    // Try to auto-link email to job by searching for job ID in subject or email address
    const jobIdPattern = /job[#\s]*([a-f0-9-]{8,})/i;
    const subjectMatch = subject?.match(jobIdPattern);
    const emailMatch = from?.match(jobIdPattern);
    
    if (subjectMatch || emailMatch) {
      const potentialJobId = subjectMatch?.[1] || emailMatch?.[1];
      
      // Try to find matching job
      const { data: job } = await supabase
        .from('jobs')
        .select('id')
        .ilike('id', `${potentialJobId}%`)
        .single();

      if (job) {
        await supabase
          .from('emails')
          .update({ job_id: job.id })
          .eq('id', email.id);
        
        console.log('Email linked to job:', job.id);
      }
    }

    return new Response(
      JSON.stringify({ success: true, emailId: email.id }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );

  } catch (error: any) {
    console.error('Error in receive-email function:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});