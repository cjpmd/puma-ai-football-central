import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import type { Json } from "@/integrations/supabase/types";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";
import { askStaff, staffFor, staffIds } from "@/lib/match-staff";
import { loadCaller, requireTeamStaff } from "@/lib/phone-data.server";
import { startingFormation } from "@/utils/formationUtils";

export const Route = createFileRoute("/api/public/event-staff")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "setEventStaff",
        summary: "Puts staff down for one group of an event, kept in the same record as on the website; the team's staff only",
        input: z.object({ eventId: z.uuid(), group: z.number().int().min(1).max(8), staff: z.array(z.uuid()).max(40) }),
        output: z.object({ staff: z.array(z.uuid()) }),
        handler: async ({ input, supabase, userId }) => {
          const found = await supabase.from("events").select("team_id, game_format, game_duration").eq("id", input.eventId).maybeSingle();
          if (found.error) throw found.error;
          if (!found.data) throw apiError(404, "Event not found");
          const event = found.data;
          requireTeamStaff(await loadCaller(supabase, userId), event.team_id);
          const [people, rows] = await Promise.all([
            staffFor(supabase, event.team_id, input.eventId),
            supabase.from("event_selections").select("id, staff_selection").eq("event_id", input.eventId).eq("team_id", event.team_id).eq("team_number", input.group),
          ]);
          if (rows.error) throw rows.error;
          const before = new Set(rows.data.flatMap((row) => staffIds(row.staff_selection)));
          const known = new Set([...people.map((person) => person.id), ...before]);
          const staff = [...new Set(input.staff)];
          if (staff.some((id) => !known.has(id))) throw apiError(400, "Someone who is not on this team's staff was put down");
          const staff_selection = staff.map((staffId) => ({ staffId })) as Json;
          const saved =
            rows.data.length > 0
              ? await supabase.from("event_selections").update({ staff_selection }).in("id", rows.data.map((row) => row.id)).select("id")
              : await supabase
                  .from("event_selections")
                  .insert({ event_id: input.eventId, team_id: event.team_id, team_number: input.group, period_number: 1, formation: startingFormation(event.game_format), duration_minutes: event.game_duration ?? 60, player_positions: [], substitute_players: [], staff_selection })
                  .select("id");
          if (saved.error?.code === "42501" || (!saved.error && saved.data.length === 0)) throw apiError(403, "Only the team's manager and coaches can change this");
          if (saved.error) throw saved.error;
          await askStaff(supabase, input.eventId, people.filter((person) => staff.includes(person.id) && !before.has(person.id)));
          return { staff };
        },
      }),
    ),
  },
});
