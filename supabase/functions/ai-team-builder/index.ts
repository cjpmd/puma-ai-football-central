import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Strip common prompt-injection patterns and constrain length. */
function sanitizeUserPrompt(raw: string | undefined | null): string {
  if (!raw) return '';
  const INJECTION_PATTERNS = [
    /system\s*:/gi,
    /ignore\s+(all\s+)?previous\s+instructions?/gi,
    /\[INST\]/gi,
    /<\|system\|>/gi,
    /<\|user\|>/gi,
    /<\|assistant\|>/gi,
    /<<SYS>>/gi,
    /you\s+are\s+now/gi,
    /disregard\s+(all\s+)?previous/gi,
    /forget\s+(all\s+)?previous/gi,
    /new\s+instructions?:/gi,
    /override\s+(previous\s+)?instructions?/gi,
  ];
  let sanitized = raw.slice(0, 500); // hard cap
  for (const pattern of INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[removed]');
  }
  return sanitized.trim();
}

/** A first name and an initial: children's surnames are not sent to the AI service. */
const shortName = (name: string) => {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1]![0]}` : first;
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      prompt,
      teamId,
      gameFormat,
      gameDuration,
      teamNumber,
      squadPlayerIds,
      currentFormation,
    } = await req.json();

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");

    if (!lovableApiKey) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // ----------------------------------------------------------
    // Per-user rate limit — each call costs a paid Gemini request.
    // verify_jwt guarantees a bearer token is present.
    // ----------------------------------------------------------
    const callerToken = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: callerData, error: callerError } = await supabase.auth.getUser(callerToken);
    const callerId = callerData?.user?.id;
    if (callerError || !callerId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Asked as the caller: the players read below belong to one team's staff.
    const asCaller = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: `Bearer ${callerToken}` } },
    });
    const runs = teamId ? await asCaller.rpc('runs_team', { p_team: teamId }) : { data: false, error: null };
    if (runs.error || runs.data !== true) {
      return new Response(JSON.stringify({ error: "Only the team's staff can do this" }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: rateLimit, error: rateLimitError } = await supabase.rpc("check_rate_limit_enhanced", {
      p_action_type: "ai_generation",
      p_user_id: callerId,
    });
    if (rateLimitError) {
      // Fail open: a limiter outage should not block AI generation entirely
      console.error("ai-team-builder: rate limit check failed:", rateLimitError);
    } else if (rateLimit?.is_blocked) {
      return new Response(
        JSON.stringify({
          error: "Too many AI requests. Please try again later.",
          blocked_until: rateLimit.blocked_until,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ----------------------------------------------------------
    // Fetch squad players
    // ----------------------------------------------------------
    let playersQuery = supabase
      .from("players")
      .select("id, name, match_stats")
      .eq("team_id", teamId)
      .eq("status", "active");

    if (squadPlayerIds && squadPlayerIds.length > 0) {
      playersQuery = playersQuery.in("id", squadPlayerIds);
    }

    const { data: squadPlayers, error: squadError } = await playersQuery;
    if (squadError) throw squadError;

    // ----------------------------------------------------------
    // Fetch historic position data from event_player_stats
    // ----------------------------------------------------------
    const playerIds = squadPlayers?.map((p) => p.id) ?? [];
    const { data: historicStats, error: statsError } = await supabase
      .from("event_player_stats")
      .select("player_id, position, minutes_played, is_captain")
      .in("player_id", playerIds)
      .order("created_at", { ascending: false })
      .limit(500);

    if (statsError) throw statsError;

    // ----------------------------------------------------------
    // Build context for AI
    // ----------------------------------------------------------
    const playersContext = squadPlayers?.map((player) => {
      const stats = player.match_stats as Record<string, unknown>;
      const historicPositions =
        historicStats
          ?.filter((s) => s.player_id === player.id)
          .map((s) => ({ position: s.position, minutes: s.minutes_played })) ?? [];

      return {
        id: player.id,
        name: shortName(player.name),
        totalGames: (stats?.totalGames as number) || 0,
        totalMinutes: (stats?.totalMinutes as number) || 0,
        captainGames: (stats?.captainGames as number) || 0,
        minutesByPosition: (stats?.minutesByPosition as Record<string, number>) || {},
        recentPositions: historicPositions.slice(0, 10),
      };
    }) ?? [];

    const systemPrompt = `You are an AI football coach assistant. Your job is to create line-ups and substitution plans.

Available Squad (${playersContext.length} players)${teamNumber ? ` for Team ${teamNumber}` : ""}:
${JSON.stringify(playersContext, null, 2)}

Game Format: ${gameFormat}
Game Duration: ${gameDuration} minutes
${currentFormation ? `Current Formation: ${currentFormation} (use this formation unless the user prompt specifies a different one)` : ""}

Guidelines:
- ${
      currentFormation
        ? `Use the ${currentFormation} formation unless the user prompt explicitly requests a different formation`
        : `Use valid formations for ${gameFormat} (e.g., 4-3-3, 3-5-2, 4-4-2 for 11-a-side; 2-3-1, 1-3-1 for 7-a-side)`
    }
- ONLY use players from the provided squad (${playersContext.length} players available)
- Position players based on their historic positions when available
- Ensure fair playing time distribution unless instructed otherwise
- Use player IDs exactly as provided
- Create realistic substitution plans
- Return valid position names (Goalkeeper, Left Back, Centre Back, Right Back, Left Midfielder, Central Midfielder, Right Midfielder, Left Forward, Centre Forward, Right Forward)`;

    // ----------------------------------------------------------
    // Call Lovable AI with structured tool output
    // ----------------------------------------------------------
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${lovableApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Coaching note: ${sanitizeUserPrompt(prompt)}` },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "create_team_selection",
              description:
                "Create a structured team selection with periods, formations, and player positions",
              parameters: {
                type: "object",
                properties: {
                  periods: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        periodNumber: { type: "number" },
                        formation: { type: "string" },
                        duration: { type: "number" },
                        positions: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              positionName: { type: "string" },
                              playerId: { type: "string" },
                            },
                            required: ["positionName", "playerId"],
                          },
                        },
                        substitutes: { type: "array", items: { type: "string" } },
                        captainId: { type: "string" },
                      },
                      required: ["periodNumber", "formation", "duration", "positions"],
                    },
                  },
                  reasoning: { type: "string" },
                },
                required: ["periods", "reasoning"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "create_team_selection" } },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again later." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Payment required. Please add credits to your Lovable workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const errorText = await response.text();
      console.error("AI Gateway error:", response.status, errorText);
      throw new Error("AI Gateway error");
    }

    const aiResult = await response.json();
    const toolCall = aiResult.choices[0]?.message?.tool_calls?.[0];

    if (!toolCall) {
      throw new Error("AI did not return structured output");
    }

    const selectionData = JSON.parse(toolCall.function.arguments);
    // Only this squad's players, each once in a line-up.
    for (const period of selectionData.periods ?? []) {
      const used = new Set<string>();
      period.positions = (period.positions ?? []).filter((spot: any) => playerIds.includes(spot.playerId) && !used.has(spot.playerId) && !!used.add(spot.playerId));
      period.substitutes = (period.substitutes ?? []).filter((id: string) => playerIds.includes(id) && !used.has(id));
      if (!playerIds.includes(period.captainId)) delete period.captainId;
    }

    return new Response(JSON.stringify(selectionData), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in ai-team-builder:", error);
    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
