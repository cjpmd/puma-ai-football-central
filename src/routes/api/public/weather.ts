import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { dayFromToday, loadCaller, requireEventAccess } from "@/lib/phone-data.server";
import { forecastInReach } from "@/lib/phone-rules";

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

export const Route = createFileRoute("/api/public/weather")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getEventWeather",
        summary: "The forecast at an event's place around its time, when the event is within five days and its place is known on the map",
        input: z.object({ eventId: z.uuid() }),
        // Null when there is no forecast to give: too far off, no place on the map, or the forecast service did not answer.
        output: z.object({
          weather: z.object({ degrees: z.number(), feelsLike: z.number().nullable(), description: z.string(), windMetresPerSecond: z.number().nullable() }).nullable(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const event = await supabase.from("events").select("team_id, date, start_time, latitude, longitude, is_home").eq("id", input.eventId).maybeSingle();
          if (event.error) throw event.error;
          if (!event.data) throw apiError(404, "Event not found");
          requireEventAccess(await loadCaller(supabase, userId), { id: input.eventId, team_id: event.data.team_id });
          if (!forecastInReach(event.data.date, dayFromToday(0))) return { weather: null };

          let lat = num(event.data.latitude);
          let lng = num(event.data.longitude);
          // An event with no place on the map that is not marked away is taken to be at the team's home ground.
          if ((lat === null || lng === null) && event.data.is_home !== false) {
            const team = await supabase.from("teams").select("home_latitude, home_longitude").eq("id", event.data.team_id).maybeSingle();
            lat = num(team.data?.home_latitude);
            lng = num(team.data?.home_longitude);
          }
          if (lat === null || lng === null) return { weather: null };

          // The forecast key lives with the existing weather function, which the website uses too.
          const eventDate = `${event.data.date}T${event.data.start_time ?? "12:00:00"}`;
          const found = await supabase.functions.invoke("weather-data", { body: { lat, lng, eventDate } });
          const data = found.data as { temp?: unknown; feels_like?: unknown; description?: unknown; windSpeed?: unknown; error?: unknown } | null;
          const degrees = num(data?.temp);
          if (found.error || !data || data.error || degrees === null || typeof data.description !== "string") return { weather: null };
          return { weather: { degrees, feelsLike: num(data.feels_like), description: data.description, windMetresPerSecond: num(data.windSpeed) } };
        },
      }),
    ),
  },
});
