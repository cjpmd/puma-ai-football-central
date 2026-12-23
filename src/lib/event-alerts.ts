import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

export interface NewEvent {
  id: string;
  title: string;
  opponent: string | null;
  /** "YYYY-MM-DD"; the first day of a repeating event. */
  date: string;
  startTime: string | null;
  place: string | null;
  /** How many days it was put on: more than one for a repeating event. */
  count: number;
}

const WAIT = 5000;

/** What the people asked to a new event read on their phone. */
export function newEventAlert(event: NewEvent): { title: string; body: string } {
  const day = new Date(`${event.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");
  const when = [day, event.startTime?.slice(0, 5)].filter(Boolean).join(" at ");
  const where = event.place ? `, ${event.place}` : "";
  return {
    title: `New: ${event.opponent ? `v ${event.opponent}` : event.title}`,
    body: event.count > 1 ? `${event.count} dates, from ${when}${where}. Say which you're going to.` : `${when}${where}. Are you going?`,
  };
}

/** Alerts the people asked to a new event. The event is already saved, so a failure is logged and nothing more. */
export async function sendEventAlert(supabase: SupabaseClient<Database>, event: NewEvent, userIds: string[]): Promise<void> {
  if (userIds.length === 0 || event.date < new Date().toISOString().slice(0, 10)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const sent = await Promise.race([
      // One answer can't cover a run of dates, so only a single event has the reply buttons.
      supabase.functions.invoke("send-push-notification", { body: { eventId: event.id, ...newEventAlert(event), userIds, askReply: event.count === 1 } }),
      new Promise<{ error: Error }>((resolve) => {
        timer = setTimeout(() => resolve({ error: new Error("took too long") }), WAIT);
      }),
    ]);
    if (sent.error) console.error("event alert not sent", sent.error.message);
  } catch (error) {
    console.error("event alert not sent", error instanceof Error ? error.message : error);
  } finally {
    clearTimeout(timer);
  }
}
