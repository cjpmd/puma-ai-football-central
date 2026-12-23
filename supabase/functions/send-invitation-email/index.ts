
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.1.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface InvitationEmailRequest {
  email: string;
  name: string;
  invitationCode: string;
  role: string;
}

/** Tells the academy's wellbeing officers a concern is waiting. The email never says who or what it is about. */
const alertOfficers = async (concernId: unknown, userId: string): Promise<Response> => {
  const answer = (status: number, success: boolean) =>
    new Response(JSON.stringify({ success }), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });
  if (typeof concernId !== "string" || !/^[0-9a-f-]{36}$/i.test(concernId)) return answer(400, false);
  // Answers only the person who reported it, and only once.
  const { data: officers, error } = await supabaseAdmin.rpc("claim_concern_alert", { p_concern: concernId, p_reporter: userId });
  if (error) throw new Error("The concern's officers couldn't be read");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!officers?.length || !key) return answer(200, false);
  // puma-ai.co.uk still serves an older site without this page, so the published app is the fallback.
  const appUrl = (Deno.env.get("APP_URL") || "https://puma-ai-football-central.lovable.app").replace(/\/+$/, "");
  const link = `${appUrl}/academy/${officers[0].academy_id}/wellbeing`;
  const resend = new Resend(key);
  // One email each, so one bad address doesn't stop the others.
  const sent = await Promise.all(officers.map((officer: { email: string }) =>
    resend.emails.send({
      from: "Origin Sports <noreply@puma-ai.co.uk>",
      to: [officer.email],
      subject: "A wellbeing concern is waiting for you",
      html: `<p>Someone has reported a wellbeing concern to your academy.</p><p><a href="${link}">Sign in to read it</a></p><p>For privacy, this email has no details.</p>`,
    }).then((result: { error: unknown }) => !result.error).catch(() => false)
  ));
  if (sent.includes(false)) console.error("A wellbeing alert email was not accepted");
  return answer(200, sent.includes(true));
};

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("Starting send-invitation-email function");

    // Per-user rate limit — verify_jwt is enabled, so a bearer token is present
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
    const userId = userData?.user?.id;
    if (userError || !userId) {
      return new Response(JSON.stringify({ error: "Unauthorized", success: false }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const payload = await req.json();
    // Never held back by the limit on invitations.
    if (payload?.kind === "wellbeing-alert") return await alertOfficers(payload.concernId, userId);

    const { data: rateLimit, error: rateLimitError } = await supabaseAdmin.rpc("check_rate_limit_enhanced", {
      p_action_type: "invitation_send",
      p_user_id: userId,
    });
    if (rateLimitError) {
      // Fail open: a limiter outage should not block invitations entirely
      console.error("Rate limit check failed:", rateLimitError);
    } else if (rateLimit?.is_blocked) {
      return new Response(
        JSON.stringify({
          error: "Too many invitations sent. Please try again later.",
          blocked_until: rateLimit.blocked_until,
          success: false,
        }),
        { status: 429, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!resendApiKey) {
      console.error("RESEND_API_KEY not found in environment variables");
      throw new Error("RESEND_API_KEY not configured. Please add your Resend API key to Supabase secrets.");
    }

    console.log("Resend API key found, initializing Resend client");
    const resend = new Resend(resendApiKey);
    
    const { email, name, invitationCode, role }: InvitationEmailRequest = payload;
    console.log(`Sending invitation to ${email} for role ${role}`);

    // Get the app URL from environment variables
    const appUrl = Deno.env.get("APP_URL") || "https://puma-ai.co.uk";
    const cleanAppUrl = appUrl.replace(/\/+$/, ''); // Remove trailing slashes
    const invitationUrl = `${cleanAppUrl}/auth?invitation=${invitationCode}`;
    
    console.log("Constructed invitation URL:", invitationUrl);

    const emailResponse = await resend.emails.send({
      from: "Origin Sports <noreply@puma-ai.co.uk>",
      to: [email],
      subject: `You've been invited to join Origin Sports as ${role}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #2563eb;">Welcome to Origin Sports!</h1>
          <p>Hi ${name},</p>
          <p>You've been invited to join Origin Sports as a <strong>${role}</strong>.</p>
          
          <div style="background-color: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
            <h3 style="margin-top: 0;">Your invitation code:</h3>
            <p style="font-size: 24px; font-weight: bold; color: #2563eb; margin: 10px 0; font-family: monospace;">${invitationCode}</p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${invitationUrl}" 
               style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
              Accept Invitation
            </a>
          </div>
          
          <p style="margin-top: 30px;">To accept your invitation:</p>
          <ol>
            <li>Click the "Accept Invitation" button above, or</li>
            <li>Go to the Origin Sports login page and use your invitation code</li>
            <li>Create your account or log in if you already have one</li>
          </ol>
          
          <p style="color: #666; font-size: 14px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px;">
            If you didn't expect this invitation, you can safely ignore this email.
            <br>
            This invitation will expire in 7 days.
          </p>
        </div>
      `,
    });

    console.log("Invitation email sent successfully:", emailResponse);

    return new Response(JSON.stringify({ 
      success: true, 
      messageId: emailResponse.data?.id,
      email: email
    }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...corsHeaders,
      },
    });
  } catch (error: any) {
    console.error("Error in send-invitation-email function:", error);
    return new Response(
      JSON.stringify({ 
        error: error.message,
        success: false
      }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
