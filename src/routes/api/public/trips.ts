import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { problemText } from "@/lib/academy/rules";
import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { createTrip, loadTrips, loadTripTeams, TripPlan } from "@/lib/trips";

export const Route = createFileRoute("/api/public/trips")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listTrips",
        summary: "Trips away the caller runs, or that one of their players is on once the plan is shared. waiting counts the replies still owed: everyone's for staff, their own for a family",
        output: z.object({
          trips: z.array(z.object({ id: z.string(), teamId: z.string(), teamName: z.string(), name: z.string(), destination: z.string(), startsOn: z.string(), endsOn: z.string(), status: z.string(), runs: z.boolean(), waiting: z.number() })),
          // Teams the caller can plan a trip for. Empty for families.
          teams: z.array(z.object({ id: z.string(), name: z.string(), club: z.string() })),
        }),
        handler: async ({ supabase }) => {
          const [trips, teams] = await Promise.all([loadTrips(supabase), loadTripTeams(supabase)]);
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
