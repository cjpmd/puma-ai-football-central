import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import { apiError } from "@/lib/api-route";

import { draftMaterial, draftRules } from "./draft";

/** A first draft of what was agreed at a review, for the coach to correct. Nothing is saved. */
export async function writeDraft(supabase: SupabaseClient<Database>, reviewId: string): Promise<string> {
  // Everything is read as the caller, so a coach can only draft from what they may already see.
  const review = await supabase.from("academy_reviews").select("player_id, coach_signed_at").eq("id", reviewId).maybeSingle();
  if (review.error) throw review.error;
  const coach = review.data ? await supabase.rpc("coaches_academy_player", { p_player: review.data.player_id }) : null;
  if (!review.data || review.data.coach_signed_at || !coach?.data) throw apiError(403, "Only the player's coach can draft a review that isn't signed yet");
  const player = await supabase.from("players").select("team_id").eq("id", review.data.player_id).maybeSingle();
  const squad = player.data?.team_id ? await supabase.from("academy_squads").select("academy_id, academies!inner(ai_drafts_enabled)").eq("team_id", player.data.team_id).maybeSingle() : null;
  if (!squad?.data?.academies.ai_drafts_enabled) throw apiError(403, "Drafting is switched off for this academy");

  const [goals, notes, voices, squadNames] = await Promise.all([
    supabase.from("academy_goals").select("title, corner, status").eq("player_id", review.data.player_id),
    supabase.from("academy_notes").select("body, audience").eq("player_id", review.data.player_id).neq("audience", "medical").order("created_at", { ascending: false }).limit(20),
    supabase.from("academy_review_voices").select("voice, body").eq("review_id", reviewId),
    supabase.rpc("academy_players", { p_academy: squad.data.academy_id }),
  ]);
  const failed = goals.error ?? notes.error ?? voices.error ?? squadNames.error;
  if (failed) throw failed;
  if (goals.data!.length === 0 && notes.data!.length === 0) throw apiError(400, "Add a goal or a note first, so there is something to draft from");

  // Not a 5xx: those are answered with "Internal error", and a coach needs to know what to do instead.
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw apiError(409, "Drafting isn't set up on this site yet. Write the review yourself for now");
  const answer = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: draftRules },
        { role: "user", content: draftMaterial({ playerNames: squadNames.data!.map((entry) => entry.player_name), goals: goals.data!, notes: notes.data!, voices: voices.data! }) },
      ],
    }),
  });
  const draft = answer.ok ? ((await answer.json()) as { choices?: { message?: { content?: string } }[] }).choices?.[0]?.message?.content?.trim() : null;
  if (!draft) throw apiError(409, "The draft couldn't be written. Try again, or write it yourself");
  return draft.slice(0, 4000);
}
