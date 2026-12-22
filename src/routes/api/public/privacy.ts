import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiGet, apiHandlers } from "@/lib/api-route";
import { PRIVACY_POLICY, PRIVACY_POLICY_UPDATED } from "@/lib/privacy-policy";

export const Route = createFileRoute("/api/public/privacy")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getPrivacyPolicy",
        summary: "The Origin Sports privacy policy, the same text the website shows at /privacy",
        public: true,
        output: z.object({
          updated: z.string(),
          // The same policy on the website, for opening or sharing.
          url: z.string(),
          sections: z.array(z.object({ heading: z.string(), paragraphs: z.array(z.string()) })),
        }),
        handler: ({ request }) => {
          const site = (process.env["LOVABLE_SITE_URL"] ?? new URL(request.url).origin).replace(/\/+$/, "");
          return { updated: PRIVACY_POLICY_UPDATED, url: `${site}/privacy`, sections: PRIVACY_POLICY };
        },
      }),
    ),
  },
});
