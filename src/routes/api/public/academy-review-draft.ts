import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { writeDraft } from "@/lib/academy/draft.server";
import { apiHandlers, apiPost } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/academy-review-draft")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "draftAcademyReview",
        summary: "A first draft of what was agreed at a review, for the coach to correct. Only where the academy has switched drafting on; names and health are left out of what is sent away, and nothing is saved",
        input: z.object({ reviewId: z.uuid() }),
        output: z.object({ draft: z.string() }),
        handler: async ({ input, supabase }) => {
          return { draft: await writeDraft(supabase, input.reviewId) };
        },
      }),
    ),
  },
});
