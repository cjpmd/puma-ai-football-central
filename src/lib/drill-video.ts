import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

const OWN_STORE = "/drill-media/";

/** An hour's link to a drill's video: from the app's own store for files a coach added, otherwise from the video library. */
export async function drillVideoUrl(db: SupabaseClient<Database>, fileUrl: string): Promise<string> {
  const at = fileUrl.indexOf(OWN_STORE);
  if (at >= 0) {
    const signed = await db.storage.from("drill-media").createSignedUrl(decodeURIComponent(fileUrl.slice(at + OWN_STORE.length)), 3600);
    if (signed.error) throw signed.error;
    return signed.data.signedUrl;
  }
  // The library's keys live with the signing function.
  const signed = await db.functions.invoke("drill-video-url", { body: { file_path: fileUrl } });
  if (signed.error) throw signed.error;
  const url = (signed.data as { url?: unknown } | null)?.url;
  if (typeof url !== "string") throw new Error("No link came back for the drill's video");
  return url;
}
