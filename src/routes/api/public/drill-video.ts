import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { drillVideoUrl } from "@/lib/drill-video";

export const Route = createFileRoute("/api/public/drill-video")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getDrillVideo",
        summary: "A link to a drill's video that works for an hour, for a drill the caller may see",
        input: z.object({ drillId: z.uuid() }),
        output: z.object({ url: z.string() }),
        handler: async ({ input, supabase }) => {
          // Read as the caller: a drill they may not see has no media row for them.
          const media = await supabase.from("drill_media").select("file_url").eq("drill_id", input.drillId).order("created_at").limit(1).maybeSingle();
          if (media.error) throw media.error;
          if (!media.data?.file_url) throw apiError(404, "This drill has no video");
          try {
            return { url: await drillVideoUrl(supabase, media.data.file_url) };
          } catch (error) {
            console.error("drill video link not made", error instanceof Error ? error.message : error);
            throw apiError(502, "The video is not available right now");
          }
        },
      }),
    ),
  },
});
