import { useIsFocused } from "expo-router";

import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { useClub } from "@/lib/club";

/** Offers fixture reminders once, after the first reply. On Home and Fixtures alike, since people reply on both; only the one in view asks. */
export function ReminderPrimer() {
  const focused = useIsFocused();
  const { upcoming } = useClub();
  return (
    <NotificationPrimer
      when={focused && upcoming.some((fixture) => fixture.replies.some((reply) => reply.going !== null))}
      symbol="bell.badge"
      title="Fixture reminders"
      body="A reminder before each match and training you're going to, and a nudge the evening before when a reply is still needed."
    />
  );
}
