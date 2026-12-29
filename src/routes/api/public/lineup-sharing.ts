import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { isMatchType } from "@/lib/phone-rules";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";

export const Route = createFileRoute("/api/public/lineup-sharing")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "shareLineup",
        summary: "Shows one match's line-up to its players and parents, or keeps it to the staff, whatever the team's settings say; the team's staff only",
        input: z.object({ eventId: z.uuid(), shared: z.boolean() }),
        output: z.object({ parents: z.boolean(), players: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const event = await supabase.from("events").select("team_id, event_type").eq("id", input.eventId).maybeSingle();
          if (event.error) throw event.error;
          if (!event.data) throw apiError(404, "Event not found");
          requireTeamStaff(await loadCaller(supabase, userId), event.data.team_id);
          if (!isMatchType(event.data.event_type)) throw apiError(400, "Only a match has a line-up to share");
          const saved = await supabase.from("events").update({ lineup_shared: input.shared }).eq("id", input.eventId).select("id");
          if (saved.error) throw saved.error;
          if (saved.data.length === 0) throw apiError(403, "Only the team's staff can do this");
          return { parents: input.shared, players: input.shared };
        },
      }),
    ),
  },
});
