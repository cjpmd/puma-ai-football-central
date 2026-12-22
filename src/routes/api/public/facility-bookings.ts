import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { clubAccess, clubTeams } from "@/lib/phone-club.server";
import { bookingClash, BOOKING_TYPES } from "@/lib/phone-rules";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const Bookings = z.object({
  facility: z.object({ id: z.uuid(), name: z.string(), description: z.string(), bookableUnits: z.string() }),
  // Whether the caller can add and remove bookings: the club's admins, chair and secretary.
  canEdit: z.boolean(),
  teams: z.array(z.object({ id: z.uuid(), name: z.string() })),
  bookings: z.array(
    z.object({
      id: z.uuid(),
      date: Day,
      startTime: z.string(),
      endTime: z.string(),
      teamName: z.string().nullable(),
      // "training", "match", "other", or whatever the website stored.
      type: z.string().nullable(),
    }),
  ),
});

async function readBookings(supabase: Db, userId: string, facilityId: string, from: string): Promise<z.input<typeof Bookings>> {
  const facility = await supabase.from("facilities").select("id, club_id, name, description, bookable_units").eq("id", facilityId).maybeSingle();
  if (facility.error) throw facility.error;
  if (!facility.data) throw apiError(404, "Facility not found");
  const access = await clubAccess(supabase, userId, facility.data.club_id);
  const [teams, rows] = await Promise.all([
    clubTeams(supabase, facility.data.club_id),
    supabase.from("facility_availability").select("id, date, start_time, end_time, booked_by_team_id, event_type").eq("facility_id", facilityId).gte("date", from).order("date").order("start_time").limit(200),
  ]);
  if (rows.error) throw rows.error;
  return {
    facility: { id: facility.data.id, name: facility.data.name, description: facility.data.description ?? "", bookableUnits: facility.data.bookable_units },
    canEdit: access.canBook,
    teams: teams.map((team) => ({ id: team.id, name: team.name })),
    bookings: rows.data.map((row) => ({
      id: row.id,
      date: row.date,
      startTime: row.start_time.slice(0, 5),
      endTime: row.end_time.slice(0, 5),
      teamName: teams.find((team) => team.id === row.booked_by_team_id)?.name ?? null,
      type: row.event_type,
    })),
  };
}

export const Route = createFileRoute("/api/public/facility-bookings")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listFacilityBookings",
        summary: "A club facility and its bookings from a day on, earliest first, for the club's members",
        input: z.object({ facilityId: z.uuid(), from: Day }),
        output: Bookings,
        handler: ({ input, supabase, userId }) => readBookings(supabase, userId, input.facilityId, input.from),
      }),
      apiPost({
        name: "changeFacilityBooking",
        summary: "Books a club facility for a time on a day, or removes a booking; the club's admins, chair and secretary",
        input: z.object({
          facilityId: z.uuid(),
          from: Day,
          change: z.discriminatedUnion("kind", [
            z.object({ kind: z.literal("add"), date: Day, startTime: Clock, endTime: Clock, teamId: z.uuid().nullable(), type: z.enum(BOOKING_TYPES) }),
            z.object({ kind: z.literal("remove"), id: z.uuid() }),
          ]),
        }),
        output: Bookings,
        handler: async ({ input, supabase, userId }) => {
          const { facilityId, change } = input;
          const now = await readBookings(supabase, userId, facilityId, change.kind === "add" ? change.date : input.from);
          const refused = apiError(403, "Only the club's admins, chair and secretary can change bookings");
          if (!now.canEdit) throw refused;
          if (change.kind === "add") {
            if (change.endTime <= change.startTime) throw apiError(400, "The finish time is before the start time");
            if (change.teamId && !now.teams.some((team) => team.id === change.teamId)) throw apiError(404, "That team is not in this club");
            if (bookingClash(now.bookings.filter((booking) => booking.date === change.date), change)) throw apiError(400, "That time overlaps another booking");
            const saved = await supabase
              .from("facility_availability")
              .insert({ facility_id: facilityId, date: change.date, start_time: change.startTime, end_time: change.endTime, is_available: false, booked_by_team_id: change.teamId, event_type: change.type })
              .select("id");
            if (saved.error?.code === "42501") throw refused;
            if (saved.error) throw saved.error;
          } else {
            const gone = await supabase.from("facility_availability").delete().eq("id", change.id).eq("facility_id", facilityId).select("id");
            if (gone.error?.code === "42501") throw refused;
            if (gone.error) throw gone.error;
            if (gone.data.length === 0) throw apiError(404, "That booking is no longer there");
          }
          return readBookings(supabase, userId, facilityId, input.from);
        },
      }),
    ),
  },
});
