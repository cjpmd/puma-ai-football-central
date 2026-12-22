import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";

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
          // The video store's keys live with the existing signing function, which the website uses too.
          const signed = await supabase.functions.invoke("drill-video-url", { body: { file_path: media.data.file_url } });
          const url = (signed.data as { url?: unknown } | null)?.url;
          if (signed.error || typeof url !== "string") {
            console.error("drill video link not made", signed.error?.message);
            throw apiError(502, "The video is not available right now");
          }
          return { url };
        },
      }),
    ),
  },
});
