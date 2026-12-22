import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers } from "@/lib/api-route";

export const Route = createFileRoute("/api/public/account")({
  server: {
    handlers: apiHandlers(
      apiDelete({
        name: "deleteAccount",
        summary: "Deletes the signed-in person's account. Club records stay, without naming them.",
        output: z.object({ deleted: z.boolean() }),
        handler: async ({ supabase, userId }) => {
          // Profile photos are the person's own files; the account goes even if one can't be removed.
          try {
            const files = await supabase.storage.from("avatars").list(userId, { limit: 100 });
            if (files.data && files.data.length > 0) {
              await supabase.storage.from("avatars").remove(files.data.map((file) => `${userId}/${file.name}`));
            }
          } catch (error) {
            console.error("[api] deleteAccount: could not remove profile photos", error);
          }

          // The database removes the caller's own account and nobody else's: it reads who is signed in itself.
          const removed = await supabase.rpc("delete_my_account");
          if (removed.error) throw removed.error;
          return { deleted: true };
        },
      }),
    ),
  },
});
