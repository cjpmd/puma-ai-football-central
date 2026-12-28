import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { Match } from "@/lib/api-schemas/match";
import { loadMatch, loadMatchEvent, refreshAfterMatchEvent } from "@/lib/phone-match.server";
import { cardToRecord, MATCH_EVENT_TYPES } from "@/lib/phone-rules";
import { squadFor } from "@/lib/squad";

// The database lets a team's listed staff record match events; anyone else is told so in words.
const refused = (error: { code?: string } | null) => error?.code === "42501";

export const Route = createFileRoute("/api/public/match")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMatch",
        summary: "A match for Game Day: the teams picked, the shared clock, the score and everything recorded so far; the team's staff only",
        input: z.object({ eventId: z.uuid() }),
        output: Match,
        handler: ({ input, supabase, userId }) => loadMatch(supabase, userId, input.eventId),
      }),
      apiPost({
        name: "recordMatchEvent",
        summary: "Records a goal, assist, save, card or substitution against a player, and returns the match as it now stands",
        input: z.object({
          eventId: z.uuid(),
          playerId: z.uuid(),
          type: z.enum(MATCH_EVENT_TYPES),
          minute: z.number().int().min(0).max(300).optional(),
          period: z.number().int().min(1).max(20).optional(),
          // For a substitution: the player coming on.
          playerOnId: z.uuid().optional(),
        }),
        output: Match,
        handler: async ({ input, supabase, userId }) => {
          const event = await loadMatchEvent(supabase, userId, input.eventId);
          if (input.type === "substitution" && !input.playerOnId) throw apiError(400, "Choose who is coming on");

          const ids = input.playerOnId ? [input.playerId, input.playerOnId] : [input.playerId];
          const squad = new Set((await squadFor(supabase, event.team_id, input.eventId)).all);
          const players = await supabase.from("players").select("id, name").in("id", ids.filter((id) => squad.has(id)));
          if (players.error) throw players.error;
          if (players.data.length !== ids.length) throw apiError(400, "That player is not in this team");

          let booked = false;
          if (input.type === "yellow_card") {
            const earlier = await supabase.from("match_events").select("id").eq("event_id", input.eventId).eq("player_id", input.playerId).eq("event_type", "yellow_card").limit(1);
            if (earlier.error) throw earlier.error;
            booked = earlier.data.length > 0;
          }
          const record = cardToRecord(input.type, booked);
          const nameOf = (id: string) => players.data.find((player) => player.id === id)?.name;
          const notes =
            input.type === "substitution" && input.playerOnId
              ? JSON.stringify({ playerOffId: input.playerId, playerOnId: input.playerOnId, playerOffName: nameOf(input.playerId), playerOnName: nameOf(input.playerOnId) })
              : record.note;

          const saved = await supabase.from("match_events").insert({
            event_id: input.eventId,
            player_id: input.playerId,
            team_id: event.team_id,
            event_type: record.type,
            ...(input.minute !== undefined ? { minute: input.minute } : {}),
            ...(input.period !== undefined ? { period_number: input.period } : {}),
            ...(notes ? { notes } : {}),
          });
          if (refused(saved.error)) throw apiError(403, "Only staff listed on the team can record match events");
          if (saved.error) throw saved.error;

          await refreshAfterMatchEvent(supabase, input.eventId, record.type === "goal");
          return loadMatch(supabase, userId, input.eventId);
        },
      }),
      apiDelete({
        name: "removeMatchEvent",
        summary: "Takes back something recorded in a match, and returns the match as it now stands",
        input: z.object({ id: z.uuid() }),
        output: Match,
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("match_events").select("event_id, event_type").eq("id", input.id).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "That was already removed");
          await loadMatchEvent(supabase, userId, found.data.event_id);
          const removed = await supabase.from("match_events").delete().eq("id", input.id).select("id");
          if (removed.error) throw removed.error;
          if (removed.data.length === 0) throw apiError(403, "Only staff listed on the team can change match events");
          await refreshAfterMatchEvent(supabase, found.data.event_id, found.data.event_type === "goal");
          return loadMatch(supabase, userId, found.data.event_id);
        },
      }),
    ),
  },
});
