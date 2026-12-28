import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { nations } from "@/lib/nations";
import { loadCaller } from "@/lib/phone-data.server";
import { canManageClub, clubRoleWord } from "@/lib/phone-rules";
import { everyAnswer } from "@/lib/every-row";

const LEVELS = ["grassroots_junior", "amateur_professional"] as const;

export const Route = createFileRoute("/api/public/clubs")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listClubs",
        summary: "The clubs the caller belongs to, or every club for a global admin",
        output: z.object({
          // A global admin also reaches the list of every account.
          globalAdmin: z.boolean(),
          clubs: z.array(
            z.object({
              id: z.uuid(),
              name: z.string(),
              logoUrl: z.string().nullable(),
              // "grassroots_junior" or "amateur_professional".
              level: z.string(),
              teams: z.number(),
              // The caller's role in the club in words; "Global admin" when they hold none.
              role: z.string(),
              canManage: z.boolean(),
            }),
          ),
        }),
        handler: async ({ supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          const [clubs, mine, teams] = await Promise.all([
            supabase.from("clubs").select("id, name, logo_url, user_group_tier").order("name").limit(500),
            supabase.from("user_clubs").select("club_id, role").eq("user_id", userId),
            everyAnswer((from, to) => supabase.from("teams").select("id, club_id").not("club_id", "is", null).order("id").range(from, to)),
          ]);
          if (clubs.error) throw clubs.error;
          if (mine.error) throw mine.error;
          if (teams.error) throw teams.error;
          return {
            globalAdmin: caller.isAdmin,
            clubs: clubs.data.flatMap((club) => {
              const roles = mine.data.filter((row) => row.club_id === club.id).map((row) => row.role);
              // The database also shows clubs a person only reaches through a team; this list is the clubs they are part of.
              if (roles.length === 0 && !caller.isAdmin) return [];
              return [
                {
                  id: club.id,
                  name: club.name,
                  logoUrl: club.logo_url,
                  level: club.user_group_tier,
                  teams: teams.data.filter((team) => team.club_id === club.id).length,
                  role: roles.length > 0 ? roles.map(clubRoleWord).join(", ") : "Global admin",
                  canManage: canManageClub({ globalAdmin: caller.isAdmin, clubRoles: roles }),
                },
              ];
            }),
          };
        },
      }),
      apiPost({
        name: "saveClub",
        summary: "Creates a club, whose creator becomes its admin, or changes a club's name, level, nation or reference number",
        input: z.object({
          // Present to change a club, absent to create one.
          id: z.uuid().optional(),
          name: z.string().trim().min(1).max(120),
          level: z.enum(LEVELS),
          referenceNumber: z.string().trim().max(60).optional(),
          // Decides the heading limits and playing formats. An app built before clubs had one doesn't send it.
          nation: z.enum(nations).optional(),
        }),
        output: z.object({ id: z.uuid() }),
        handler: async ({ input, supabase }) => {
          const fields = { name: input.name, user_group_tier: input.level, reference_number: input.referenceNumber || null, ...(input.nation ? { nation: input.nation } : {}) };
          if (input.id) {
            const changed = await supabase.from("clubs").update(fields).eq("id", input.id).select("id");
            // A club with an academy keeps its level: the database refuses a step down and says so.
            if (changed.error?.code === "P0001" || changed.error?.code === "23514") throw apiError(400, changed.error.message);
            if (changed.error) throw changed.error;
            if (changed.data.length === 0) throw apiError(403, "Only the club's admins can change it");
            return { id: input.id };
          }
          // Not read back: whoever creates a club may only see it once they are its admin, which happens just after.
          const id = crypto.randomUUID();
          const created = await supabase.from("clubs").insert({ id, ...fields, subscription_type: "free" });
          if (created.error?.code === "42501") throw apiError(403, "Your account can't create a club");
          if (created.error) throw created.error;
          return { id };
        },
      }),
    ),
  },
});
