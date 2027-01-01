import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { mediaSummary } from "@/lib/media-phone.server";

export const Route = createFileRoute("/api/public/media-summary")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMediaSummary",
        summary: "Whether to offer Video and numbers on the Home tab, and how many of the caller's players still need a permission answer. Also how many academy notices they have, and how many are new or wait for a yes, and the joining forms they still have to finish",
        output: z.object({ shown: z.boolean(), waiting: z.number(), notices: z.number(), newNotices: z.number(), joining: z.array(z.object({ player: z.uuid(), name: z.string(), left: z.number() })) }),
        handler: async ({ supabase, userId }) => mediaSummary({ supabase, userId, today: "" }),
      }),
    ),
  },
});
