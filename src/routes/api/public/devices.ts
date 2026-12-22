import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiDelete, apiHandlers, apiPost } from "@/lib/api-route";

// The address Apple or Google gives a phone for notifications. The website's notification sender reads the same table.
export const Route = createFileRoute("/api/public/devices")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "registerPushDevice",
        summary: "Saves this phone's notification address against the signed-in account",
        input: z.object({
          token: z.string().trim().min(16).max(4096),
          platform: z.enum(["ios", "android"]),
          // The app's bundle or package id, so the alert goes to the right app.
          appId: z.string().trim().min(1).max(200).optional(),
          deviceName: z.string().trim().max(120).optional(),
        }),
        output: z.object({ registered: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const saved = await supabase.from("device_tokens").upsert(
            {
              user_id: userId,
              token: input.token,
              platform: input.platform,
              app_id: input.appId ?? null,
              device_name: input.deviceName ?? null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,token" },
          );
          if (saved.error) throw saved.error;
          return { registered: true };
        },
      }),
      apiDelete({
        name: "unregisterPushDevice",
        summary: "Stops notifications to this phone for the signed-in account",
        input: z.object({ token: z.string().trim().min(16).max(4096) }),
        output: z.object({ registered: z.boolean() }),
        handler: async ({ input, supabase, userId }) => {
          const removed = await supabase.from("device_tokens").delete().eq("user_id", userId).eq("token", input.token);
          if (removed.error) throw removed.error;
          return { registered: false };
        },
      }),
    ),
  },
});
