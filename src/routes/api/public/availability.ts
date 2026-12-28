import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isTeamStaff, loadCaller, replySubjects } from "@/lib/phone-data.server";
import { availabilityStatus, isAccountReplyClash } from "@/lib/phone-rules";

export const Route = createFileRoute("/api/public/availability")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setAvailability",
        summary: "Saves whether a linked player, or the caller as staff, is going to an event",
        input: z.object({
          eventId: z.uuid(),
          // A player linked to the caller's account; leave out to answer for the caller as staff.
          playerId: z.uuid().nullable().optional(),
          // true going, false not going, null takes the reply back.
          going: z.boolean().nullable(),
        }),
        output: z.object({ going: z.boolean().nullable() }),
        handler: async ({ input, supabase, userId }) => {
          const event = await supabase.from("events").select("id, team_id").eq("id", input.eventId).maybeSingle();
          if (event.error) throw event.error;
          if (!event.data) throw apiError(404, "Event not found");

          const caller = await loadCaller(supabase, userId);
          const status = availabilityStatus(input.going);
          const now = new Date().toISOString();
          const respondedAt = input.going === null ? null : now;

          if (input.playerId) {
            const player = caller.players.find((linked) => linked.id === input.playerId);
            if (!player || !replySubjects(caller, event.data.team_id, event.data.id).some((subject) => subject.playerId === player.id)) throw apiError(403, "This player is not linked to your account for this team");

            // One shared reply per player and event, so every account linked to the player sees the same answer.
            const existing = await supabase
              .from("event_availability")
              .select("id")
              .eq("event_id", input.eventId)
              .eq("player_id", player.id)
              .eq("role", "player")
              .maybeSingle();
            if (existing.error) throw existing.error;
            if (existing.data) {
              const saved = await supabase
                .from("event_availability")
                .update({ status, last_updated_by: userId, responded_at: respondedAt, updated_at: now })
                .eq("id", existing.data.id);
              if (saved.error) throw saved.error;
            } else if (input.going !== null) {
              const row = {
                event_id: input.eventId,
                player_id: player.id,
                role: "player",
                status,
                last_updated_by: userId,
                responded_at: respondedAt,
              };
              let saved = await supabase.from("event_availability").insert({ ...row, user_id: userId });
              // A parent's second child in the same event: the reply belongs to the player, so it is saved without an owning account.
              if (isAccountReplyClash(saved.error)) saved = await supabase.from("event_availability").insert({ ...row, user_id: null });
              if (saved.error) throw saved.error;
            }

            // As on the website: a player who can't make it comes out of the event's squad and formation.
            if (input.going === false) {
              const removed = await supabase.rpc("remove_unavailable_player_from_event", {
                p_event_id: input.eventId,
                p_user_id: userId,
                p_player_id: player.id,
              });
              if (removed.error) console.error("[api] setAvailability: could not take the player out of the squad", removed.error.code);
            }
            return { going: input.going };
          }

          if (!isTeamStaff(caller, event.data.team_id)) throw apiError(403, "Only staff of this team answer for themselves");
          const saved = await supabase
            .from("event_availability")
            .upsert(
              { event_id: input.eventId, user_id: userId, role: "staff", status, last_updated_by: userId, responded_at: respondedAt, updated_at: now },
              { onConflict: "event_id,user_id,role" },
            );
          if (saved.error) throw saved.error;
          return { going: input.going };
        },
      }),
    ),
  },
});
