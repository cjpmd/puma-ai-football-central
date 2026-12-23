import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // It rewrites every player with the service role, so only a global admin may start it.
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: caller } = await supabase.auth.getUser(token);
    const { data: profile } = caller?.user
      ? await supabase.from("profiles").select("roles").eq("id", caller.user.id).maybeSingle()
      : { data: null };
    if (!(profile?.roles ?? []).includes("global_admin")) {
      return new Response(JSON.stringify({ error: "Only an administrator can do this" }), {
        status: caller?.user ? 403 : 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: players } = await supabase
      .from("players")
      .select("id, name, date_of_birth, squad_number, type, team_id, status")
      .eq("status", "active");

    if (!players?.length) {
      return new Response(JSON.stringify({ updated: 0, total: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const now = new Date();
    const cutoff7 = new Date(now.getTime() - 7 * 86400000).toISOString().split("T")[0];

    const { data: loads } = await supabase
      .from("training_load")
      .select("player_id, session_date, load_au")
      .gte("session_date", cutoff7);

    const { data: injuries } = await supabase
      .from("injury_record")
      .select("player_id, resolved_at")
      .is("resolved_at", null);

    const loadsMap = new Map<string, any[]>();
    (loads ?? []).forEach((l: any) => {
      if (!loadsMap.has(l.player_id)) loadsMap.set(l.player_id, []);
      loadsMap.get(l.player_id)!.push(l);
    });

    const injuredSet = new Set((injuries ?? []).map((i: any) => i.player_id));

    const updates: Record<string, unknown>[] = [];

    for (const player of players) {
      const playerLoads = loadsMap.get(player.id) ?? [];
      const load7d = playerLoads.reduce((sum: number, load: any) => sum + (load.load_au ?? 0), 0);

      // Whether a player can play, and no more: no rating, growth label or injury-risk figure is worked out from load.
      const summary = {
        availability_status: injuredSet.has(player.id) ? "unavailable" : "available",
        load_7d: Math.round(load7d),
        synced_at: now.toISOString(),
      };

      // players has NOT NULL columns without defaults, so the upsert payload
      // must carry them even though only performance_summary changes.
      updates.push({
        id: player.id,
        name: player.name,
        date_of_birth: player.date_of_birth,
        squad_number: player.squad_number,
        type: player.type,
        team_id: player.team_id,
        performance_summary: summary,
      });
    }

    const { error: upsertError } = await supabase
      .from("players")
      .upsert(updates, { onConflict: "id" });
    if (upsertError) throw upsertError;

    return new Response(JSON.stringify({ updated: updates.length, total: players.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
