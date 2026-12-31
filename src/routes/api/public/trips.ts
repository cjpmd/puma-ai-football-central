import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { playerNames } from "@/lib/phone-data.server";
import { createTrip, loadTrips, loadTripTeams, TripPlan } from "@/lib/trips";

export const Route = createFileRoute("/api/public/trips")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTrips",
        summary: "Trips away the caller runs, or that one of their players is on once the plan is shared. waiting counts the replies still owed: everyone's for staff, their own for a family",
        output: z.object({
          trips: z.array(z.object({ id: z.string(), teamId: z.string(), teamName: z.string(), name: z.string(), destination: z.string(), startsOn: z.string(), endsOn: z.string(), status: z.string(), runs: z.boolean(), waiting: z.number(),
            // The caller's own players on the trip. going is null until someone replies; mayAnswer is false for a child looking at their own trip.
            replyBy: z.string().nullable(),
            own: z.array(z.object({ playerId: z.string(), name: z.string(), going: z.boolean().nullable(), mayAnswer: z.boolean() })) })),
          // Teams the caller can plan a trip for. Empty for families.
          teams: z.array(z.object({ id: z.string(), name: z.string(), club: z.string() })),
        }),
        handler: async ({ supabase }) => {
          const [trips, teams] = await Promise.all([loadTrips(supabase), loadTripTeams(supabase)]);
          const nameOf = await playerNames(supabase, [...new Set(trips.filter((trip) => trip.own.length > 0).map((trip) => trip.team_id))]);
          return { teams, trips: trips.map((trip) => ({
            id: trip.id,
            teamId: trip.team_id,
            teamName: trip.team_name,
            name: trip.name,
            destination: trip.destination,
            startsOn: trip.starts_on,
            endsOn: trip.ends_on,
            status: trip.status,
            runs: trip.runs,
            waiting: trip.waiting,
            replyBy: trip.own[0]?.reply_by ?? null,
            own: trip.own.map((own) => ({ playerId: own.player_id, name: nameOf({ id: own.player_id, name: own.name, team_id: trip.team_id }), going: own.going, mayAnswer: own.may_answer })),
          })) };
        },
      }),
      apiPost({
        name: "addTrip",
        summary: "Starts a trip for a team, hidden from families until it is shared",
        input: z.object({ teamId: z.uuid(), plan: TripPlan }),
        output: z.object({ id: z.string() }),
        handler: async ({ input, supabase }) => {
          try {
            return { id: await createTrip(supabase, input.teamId, input.plan) };
          } catch (error) {
            throw apiError(400, problemText(error));
          }
        },
      }),
    ),
  },
});
