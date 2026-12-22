import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { loadCaller } from "@/lib/phone-data.server";

const PAGE = 50;

export const Route = createFileRoute("/api/public/users")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listUsers",
        summary: "Every account, fifty at a time, searched by name or email; global admins only",
        input: z.object({ search: z.string().trim().max(120).optional(), offset: z.number().int().min(0).max(100000).optional() }),
        output: z.object({
          users: z.array(z.object({ id: z.uuid(), name: z.string(), email: z.string().nullable(), phone: z.string().nullable(), roles: z.array(z.string()), joined: z.string().nullable() })),
          more: z.boolean(),
        }),
        handler: async ({ input, supabase, userId }) => {
          const caller = await loadCaller(supabase, userId);
          if (!caller.isAdmin) throw apiError(403, "Only a global admin sees every account");
          const offset = input.offset ?? 0;
          let query = supabase.from("profiles").select("id, name, email, phone, roles, created_at").order("name").range(offset, offset + PAGE);
          // Commas, brackets and wildcards would change the filter itself, so they are taken out of what was typed.
          const term = (input.search ?? "").replace(/[,()%*\\]/g, " ").trim();
          if (term) query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%`);
          const found = await query;
          if (found.error) throw found.error;
          return {
            users: found.data.slice(0, PAGE).map((profile) => ({
              id: profile.id,
              name: profile.name?.trim() || "No name",
              email: profile.email,
              phone: profile.phone?.trim() || null,
              roles: profile.roles ?? [],
              joined: profile.created_at,
            })),
            more: found.data.length > PAGE,
          };
        },
      }),
    ),
  },
});
