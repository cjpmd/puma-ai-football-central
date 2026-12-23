import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { alertOfficers } from "@/lib/academy/alert";
import { problemText } from "@/lib/academy/rules";
import { apiError, apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/academy-concern")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "reportAcademyConcern",
        summary: "Gives a wellbeing concern to the academy's named officers. Nothing here can read it back; alerted is false when it was saved but no officer could be emailed",
        input: z.object({ academyId: z.uuid(), playerId: z.uuid().nullable(), about: z.string().trim().max(200), body: z.string().trim().min(1).max(4000) }),
        output: z.object({ alerted: z.boolean() }),
        handler: async ({ input, supabase }) => {
          // The database takes a missing player, though its generated type says otherwise.
          const saved = await supabase.rpc("report_concern", { p_academy: input.academyId, p_player: input.playerId as string, p_about: input.about, p_body: input.body });
          if (saved.error) throw apiError(saved.error.code === "42501" ? 403 : 400, problemText(saved.error));
          return { alerted: await alertOfficers(supabase, saved.data) };
        },
      }),
    ),
  },
});
