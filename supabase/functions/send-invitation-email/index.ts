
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

const reply = (status: number, body: Record<string, unknown>): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...corsHeaders } });

// puma-ai.co.uk still serves an older site without these pages, so a setting that names it is passed over.
const appUrl = (): string => {
  const set = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
  return set && !/\/\/(www\.)?puma-ai\.co\.uk$/i.test(set) ? set : "https://puma-ai-football-central.lovable.app";
};
const plain = (text: string): string => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);
const ROLES: Record<string, string> = {
  team_coach: "a coach", staff: "a coach", team_assistant_manager: "an assistant manager", team_manager: "a manager", parent: "a parent or guardian", player: "a player",
  club_admin: "a club admin", club_chair: "the club's chair", club_secretary: "the club's secretary",
};
const FROM = "Origin Sports <noreply@puma-ai.co.uk>";

const send = async (to: string, subject: string, html: string): Promise<boolean> => {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) {
    console.error("RESEND_API_KEY is not set");
    return false;
  }
  const done = await new Resend(key).emails.send({ from: FROM, to: [to], subject, html }).catch((error: unknown) => ({ error }));
  // The reason, never the address.
  if (done.error) console.error("The email was not accepted:", JSON.stringify(done.error).replace(/[^\s"@]+@[^\s"@]+/g, "someone").slice(0, 300));
  return !done.error;
};

/** Emails an invitation the caller made. Every word and the address come from the saved invitation, never from the request; a child is never named. */
const emailInvitation = async (id: unknown, userId: string): Promise<Response> => {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return reply(400, { success: false });
  const { data: invitation, error } = await supabaseAdmin
    .from("user_invitations")
    .select("email, name, role, invitation_code, expires_at, teams(name), clubs(name)")
    .eq("id", id).eq("invited_by", userId).eq("status", "pending").gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error("The invitation couldn't be read");
  if (!invitation) return reply(404, { success: false });
  const one = (found: unknown) => (Array.isArray(found) ? found[0] : found) as { name: string } | null;
  const joins = (one(invitation.teams) ?? one(invitation.clubs))?.name ?? "a team";
  const link = `${appUrl()}/auth?invitation=${encodeURIComponent(invitation.invitation_code)}`;
  const until = new Date(invitation.expires_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });
  const sent = await send(
    invitation.email,
    `You're invited to join ${joins.replace(/[\r\n]+/g, " ").slice(0, 100)}`,
    `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f1f1f;max-width:560px;margin:0 auto;padding:24px">
      <p>Hello ${plain(invitation.name)},</p>
      <p>You've been invited to join <strong>${plain(joins)}</strong> on Origin Sports as ${ROLES[invitation.role] ?? "a member"}.</p>
      <p style="margin:28px 0"><a href="${link}" style="background:#6d28d9;color:#ffffff;padding:14px 24px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">Open the invitation</a></p>
      <p>It works until ${until}, and only with this email address.</p>
      <p style="color:#595959;font-size:14px">If the button doesn't work, copy this into your browser:<br><span style="word-break:break-all">${link}</span></p>
      <p style="color:#595959;font-size:14px">Not expecting this? You can ignore it.</p>
    </div>`,
  );
  return reply(200, { success: sent });
};

/** Tells the academy's wellbeing officers a concern is waiting. The email never says who or what it is about. */
const alertOfficers = async (concernId: unknown, userId: string): Promise<Response> => {
  const answer = (status: number, success: boolean) => reply(status, { success });
  if (typeof concernId !== "string" || !/^[0-9a-f-]{36}$/i.test(concernId)) return answer(400, false);
  // Answers only the person who reported it, and only once.
  const { data: officers, error } = await supabaseAdmin.rpc("claim_concern_alert", { p_concern: concernId, p_reporter: userId });
  if (error) throw new Error("The concern's officers couldn't be read");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!officers?.length || !key) return answer(200, false);
  const link = `${appUrl()}/academy/${officers[0].academy_id}/wellbeing`;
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

    if (payload?.kind === "invitation") return await emailInvitation(payload.invitationId, userId);
    if (payload?.kind === "test") {
      // A system administrator, to their own address.
      const { data: profile } = await supabaseAdmin.from("profiles").select("roles").eq("id", userId).maybeSingle();
      if (!profile?.roles?.includes("global_admin") || !userData.user.email) return reply(403, { success: false });
      return reply(200, { success: await send(userData.user.email, "Test email from Origin Sports", "<p>Emails from Origin Sports are arriving.</p>") });
    }
    return reply(400, { success: false });
  } catch (error) {
    console.error("send-invitation-email failed:", error instanceof Error ? error.message : "unknown");
    return reply(500, { success: false });
  }
};

serve(handler);
