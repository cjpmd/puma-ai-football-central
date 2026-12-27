import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { mediaSummary } from "@/lib/media-phone.server";

export const Route = createFileRoute("/api/public/media-summary")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMediaSummary",
        summary: "Whether to offer Video and numbers on the Home tab, and how many of the caller's players still need a permission answer",
        output: z.object({ shown: z.boolean(), waiting: z.number() }),
        handler: async ({ supabase, userId }) => mediaSummary({ supabase, userId, today: "" }),
      }),
    ),
  },
});
