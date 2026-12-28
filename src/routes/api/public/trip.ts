import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { playerNames } from "@/lib/phone-data.server";
import { alertFamilies, answerTrip, changeTrip, countHeads, loadTrip, loadTripSquad, Trip, tripGaps, TripChange, TripReply } from "@/lib/trips";

export const Route = createFileRoute("/api/public/trip")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getTrip",
        summary: "One trip: its plan for families, plus players, replies and head counts for the staff who run it. gaps is what still needs doing and squad the players to choose from, both for staff",
        input: z.object({ id: z.uuid() }),
        output: z.object({ trip: Trip, gaps: z.array(z.string()), squad: z.array(z.object({ playerId: z.string(), name: z.string() })) }),
        handler: async ({ input, supabase }) => {
          let trip;
          try {
            trip = await loadTrip(supabase, input.id);
          } catch (error) {
            if ((error as { code?: string }).code === "42501") throw apiError(404, "This trip isn't there, or isn't shared with you");
            throw error;
          }
          const [nameOf, squad] = await Promise.all([playerNames(supabase, [trip.teamId]), trip.runs ? loadTripSquad(supabase, trip.teamId, trip.id) : []]);
          const named = <T extends { playerId: string; name: string }>(person: T): T => ({ ...person, name: nameOf({ id: person.playerId, name: person.name, team_id: trip.teamId }) });
          return { trip: { ...trip, own: trip.own.map(named), people: trip.people?.map(named) ?? null }, gaps: trip.runs ? tripGaps(trip) : [], squad: squad.map(named) };
        },
      }),
      apiPost({
        name: "changeTrip",
        summary: "What people do to a trip. change: staff edit the plan, itinerary, staff, players and rooms, share it or cancel it. reply: a parent answers for their child. count: a head count. alert: tells families; sent is how many devices took it, null when it couldn't be sent",
        input: z.object({
          id: z.uuid(),
          act: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("change"), change: TripChange }),
            z.object({ kind: z.literal("reply"), reply: TripReply }),
            z.object({ kind: z.literal("count"), label: z.string().trim().min(1).max(120), present: z.array(z.uuid()).max(200) }),
            z.object({ kind: z.literal("alert"), alert: z.enum(["shared", "changed", "cancelled", "reminder"]) }),
          ]),
        }),
        output: z.object({ sent: z.number().nullable() }),
        handler: async ({ input: { id, act }, supabase }) => {
          if (act.kind === "alert") return { sent: await alertFamilies(supabase, id, act.alert) };
          try {
            if (act.kind === "change") await changeTrip(supabase, id, act.change);
            else if (act.kind === "reply") await answerTrip(supabase, id, act.reply);
            else await countHeads(supabase, id, act.label, act.present);
          } catch (error) {
            throw apiError(400, problemText(error));
          }
          return { sent: null };
        },
      }),
    ),
  },
});
