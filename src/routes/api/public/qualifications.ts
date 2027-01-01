import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { QualificationLine } from "@/lib/api-schemas/phone";
import { apiDelete, apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { ukToday } from "@/lib/phone-rules";
import { inQualificationOrder, loadMyQualifications, NO_CHECKS_HERE, QUALIFICATION_KIND_VALUES, QUALIFICATION_KINDS, qualificationLine, QUALIFICATIONS_WHO, removeMyQualification, saveMyQualification } from "@/lib/qualifications";

type Db = Parameters<Parameters<typeof apiGet>[0]["handler"]>[0]["supabase"];

const Mine = z.object({
  // The kinds to choose from, in words, so a new one reaches installed apps.
  kinds: z.array(z.object({ value: z.string(), label: z.string() })),
  // Who can read them, and what not to put here.
  who: z.string(),
  hint: z.string(),
  items: z.array(QualificationLine.extend({ kind: z.string(), awardedBy: z.string().nullable(), gotOn: z.string().nullable(), until: z.string().nullable() })),
});

async function readMine(supabase: Db): Promise<z.input<typeof Mine>> {
  const today = ukToday();
  const items = inQualificationOrder(await loadMyQualifications(supabase));
  return {
    kinds: QUALIFICATION_KINDS.map(({ value, label }) => ({ value, label })),
    who: QUALIFICATIONS_WHO,
    hint: NO_CHECKS_HERE,
    items: items.map((item) => ({ ...qualificationLine(item, today), kind: item.kind, awardedBy: item.awardedBy, gotOn: item.gotOn, until: item.until })),
  };
}

/** The database's own words where it wrote some for people. */
const refused = (error: unknown): unknown => {
  const { code, message = "" } = (error ?? {}) as { code?: string; message?: string };
  if (message.startsWith("said: ")) return apiError(400, message.slice(6));
  if (code === "42501") return apiError(403, "Only staff of a team, club or academy can add these");
  return error;
};

const day = z.iso.date().nullable();

export const Route = createFileRoute("/api/public/qualifications")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getMyQualifications",
        summary: "The signed-in person's own coaching badges, courses, first aid and other qualifications",
        output: Mine,
        handler: ({ supabase }) => readMine(supabase),
      }),
      apiPost({
        name: "saveMyQualification",
        summary: "Adds one of the signed-in person's own qualifications, or changes one when its id is given; staff only",
        input: z.object({ id: z.uuid().nullable(), kind: z.enum(QUALIFICATION_KIND_VALUES), title: z.string().trim().min(2).max(120), awardedBy: z.string().trim().max(120).nullable(), gotOn: day, until: day }),
        output: Mine,
        handler: async ({ input, supabase }) => {
          try {
            await saveMyQualification(supabase, input);
          } catch (error) {
            throw refused(error);
          }
          return readMine(supabase);
        },
      }),
      apiDelete({
        name: "removeMyQualification",
        summary: "Removes one of the signed-in person's own qualifications",
        input: z.object({ id: z.uuid() }),
        output: Mine,
        handler: async ({ input, supabase }) => {
          await removeMyQualification(supabase, input.id);
          return readMine(supabase);
        },
      }),
    ),
  },
});
