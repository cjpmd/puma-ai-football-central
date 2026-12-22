import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { useClub } from "@/lib/club";
import { useNotificationPermission } from "@/lib/os/notifications";
import { eventIdFromAlert, pushCapable, registerThisPhone, reminders } from "@/lib/push";
import { planReminders } from "@/lib/reminders";

/** Keeps this phone's reminders in step with the fixtures, registers it for the club's alerts, and opens the fixture a notification was about. */
export function Notifier() {
  const router = useRouter();
  const { signedIn, upcoming, now, me } = useClub();
  const { allowed } = useNotificationPermission();

  const plan = useMemo(
    () =>
      (signedIn ? planReminders(upcoming, now) : []).map((reminder) => ({
        id: reminder.id,
        kind: "fixture" as const,
        title: reminder.title,
        ...(reminder.body ? { body: reminder.body } : {}),
        at: reminder.at,
        data: { fixtureId: reminder.fixtureId },
      })),
    [signedIn, upcoming, now],
  );
  // Signed out, the list is empty and every waiting reminder is cancelled.
  reminders.useSchedule(plan);

  // A tap can arrive before the saved session has been read; it waits here until the fixture can open.
  const waiting = useRef<string | null>(null);
  const open = useCallback(
    (id: string) => {
      if (!signedIn) {
        waiting.current = id;
        return;
      }
      waiting.current = null;
      router.push({ pathname: "/event/[id]", params: { id } });
    },
    [signedIn, router],
  );
  useEffect(() => {
    if (signedIn && waiting.current) open(waiting.current);
  }, [signedIn, open]);

  reminders.useAction("fixture", (event) => {
    const id = event.data["fixtureId"];
    if (typeof id === "string") open(id);
  });

  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!pushCapable) return;
    const handle = (response: Notifications.NotificationResponse) => {
      const key = `${response.notification.request.identifier}|${response.notification.date}`;
      if (seen.current.has(key)) return;
      seen.current.add(key);
      const id = eventIdFromAlert(response);
      if (id) open(id);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    // The app may have been opened by the tap itself.
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    return () => subscription.remove();
  }, [open]);

  const userId = me?.id ?? null;
  useEffect(() => {
    if (signedIn && allowed && userId) void registerThisPhone();
  }, [signedIn, allowed, userId]);

  return null;
}
