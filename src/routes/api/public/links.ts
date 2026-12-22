import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/links")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getAppLinks",
        summary: "Pages of the Origin Sports website the phone app sends people to",
        public: true,
        output: z.object({ resetPasswordUrl: z.string(), privacyUrl: z.string(), siteUrl: z.string() }),
        handler: ({ request }) => {
          const site = (process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/+$/, "");
          return { resetPasswordUrl: `${site}/reset-password`, privacyUrl: `${site}/privacy`, siteUrl: `${site}/` };
        },
      }),
    ),
  },
});
