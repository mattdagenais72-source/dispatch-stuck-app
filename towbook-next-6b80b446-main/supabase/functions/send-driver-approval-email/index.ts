import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@4.0.0";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ApprovalEmailRequest {
  email: string;
  name: string;
  approval_status: 'approved' | 'rejected' | 'pending';
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, name, approval_status }: ApprovalEmailRequest = await req.json();

    console.log(`Sending ${approval_status} email to ${email} (${name})`);

    if (!email || !approval_status) {
      throw new Error("Missing required fields: email and approval_status");
    }

    // Only send emails for approved or rejected status
    if (approval_status === 'pending') {
      return new Response(
        JSON.stringify({ message: "No email sent for pending status" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const isApproved = approval_status === 'approved';
    const subject = isApproved 
      ? "Welcome to STUCK - Your Driver Account is Approved!" 
      : "STUCK Driver Application Update";

    const htmlContent = isApproved ? `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: hsl(28, 94%, 54%);">Welcome to STUCK!</h1>
        <p>Hi ${name || 'Driver'},</p>
        <p>Great news! Your driver account has been approved and you're ready to start receiving jobs.</p>
        <h2>Next Steps:</h2>
        <ol>
          <li>Log in to your driver portal at <a href="${Deno.env.get('VITE_SUPABASE_URL')?.replace('supabase.co', 'lovable.app') || 'your-app-url'}/driver">${Deno.env.get('VITE_SUPABASE_URL')?.replace('supabase.co', 'lovable.app') || 'your-app-url'}/driver</a></li>
          <li>Toggle your availability to "Available" to start receiving job notifications</li>
          <li>Make sure to enable location sharing for accurate job matching</li>
        </ol>
        <p>We're excited to have you on the team!</p>
        <p style="margin-top: 30px;">
          Best regards,<br>
          <strong>The STUCK Team</strong>
        </p>
      </div>
    ` : `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: hsl(28, 94%, 54%);">STUCK Driver Application Update</h1>
        <p>Hi ${name || 'Driver'},</p>
        <p>Thank you for your interest in joining STUCK as a driver.</p>
        <p>After reviewing your application, we're unable to approve your account at this time. This decision may be based on various factors including service area coverage, required documentation, or current driver capacity in your region.</p>
        <p>If you have questions about this decision or would like to provide additional information, please contact us.</p>
        <p style="margin-top: 30px;">
          Best regards,<br>
          <strong>The STUCK Team</strong>
        </p>
      </div>
    `;

    const emailResponse = await resend.emails.send({
      from: "STUCK <onboarding@resend.dev>",
      to: [email],
      subject: subject,
      html: htmlContent,
    });

    console.log("Email sent successfully:", emailResponse);

    return new Response(
      JSON.stringify({ success: true, data: emailResponse }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  } catch (error: any) {
    console.error("Error in send-driver-approval-email function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
