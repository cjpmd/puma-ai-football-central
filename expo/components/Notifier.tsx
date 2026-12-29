import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef } from "react";

import { useToast } from "@/components/ui/Toast";
import { getFixture, setAvailability } from "@/lib/api.gen";
import { useClub } from "@/lib/club";
import { useNotificationPermission } from "@/lib/os/notifications";
import { skipOpening } from "@/lib/opening-memory";
import { eventIdFromAlert, pushCapable, registerThisPhone, reminders, tripIdFromAlert } from "@/lib/push";
import { planReminders, replyMeant } from "@/lib/reminders";

/** Keeps this phone's reminders in step with the fixtures, registers it for the club's alerts, and opens the fixture a notification was about. */
export function Notifier() {
  const router = useRouter();
  const toast = useToast();
  const { signedIn, everyone, now, me, refresh } = useClub();
  const { allowed } = useNotificationPermission();

  const plan = useMemo(
    () =>
      (signedIn ? planReminders(everyone, now) : []).map((reminder) => ({
        id: reminder.id,
        kind: reminder.ask ? ("reply" as const) : ("fixture" as const),
        title: reminder.title,
        ...(reminder.body ? { body: reminder.body } : {}),
        at: reminder.at,
        data: { fixtureId: reminder.fixtureId },
      })),
    [signedIn, everyone, now],
  );
  // Signed out, the list is empty and every waiting reminder is cancelled.
  reminders.useSchedule(plan);

  // A tap can arrive before the saved session has been read; it waits here until the fixture can open.
  const waiting = useRef<{ id: string; going: boolean | null } | null>(null);
  /** Opens the event, saving the reply first when one of the buttons was pressed. */
  const open = useCallback(
    async (id: string, going: boolean | null = null) => {
      skipOpening();
      if (!signedIn) {
        waiting.current = { id, going };
        return;
      }
      waiting.current = null;
      let message: string | null = null;
      if (going !== null) {
        try {
          const reply = replyMeant((await getFixture({ id })).fixture.replies);
          if (reply) {
            await setAvailability({ eventId: id, playerId: reply.playerId, going });
            message = `${reply.playerId === null ? "You're" : `${reply.name} is`} ${going ? "going" : "not going"}`;
            void refresh();
          } else message = "Choose who this reply is for.";
        } catch {
          message = "That reply wasn't saved. Try again here.";
        }
      }
      router.push({ pathname: "/event/[id]", params: { id } });
      if (message) toast.show({ message });
    },
    [signedIn, router, refresh, toast],
  );
  const waitingTrip = useRef<string | null>(null);
  const openTrip = useCallback(
    (id: string) => {
      skipOpening();
      waitingTrip.current = signedIn ? null : id;
      if (signedIn) router.push({ pathname: "/trip/[id]", params: { id } });
    },
    [signedIn, router],
  );
  useEffect(() => {
    if (signedIn && waitingTrip.current) openTrip(waitingTrip.current);
    if (signedIn && waiting.current) void open(waiting.current.id, waiting.current.going);
  }, [signedIn, open, openTrip]);

  reminders.useAction("fixture", (event) => {
    const id = event.data["fixtureId"];
    if (typeof id === "string") void open(id);
  });
  reminders.useAction("reply", (event) => {
    // The phone's own reminder names the fixture, the club's alert names the event: the same thing.
    const id = event.data["fixtureId"] ?? event.data["eventId"];
    if (typeof id === "string" && id) void open(id, event.action === "going" ? true : event.action === "out" ? false : null);
  });

  const seen = useRef(new Set<string>());
  useEffect(() => {
    if (!pushCapable) return;
    const handle = (response: Notifications.NotificationResponse) => {
      const key = `${response.notification.request.identifier}|${response.notification.date}`;
      if (seen.current.has(key)) return;
      seen.current.add(key);
      const tripId = tripIdFromAlert(response);
      if (tripId) return openTrip(tripId);
      const id = eventIdFromAlert(response);
      if (id) void open(id);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    // The app may have been opened by the tap itself.
    const last = Notifications.getLastNotificationResponse();
    if (last) handle(last);
    return () => subscription.remove();
  }, [open, openTrip]);

  const userId = me?.id ?? null;
  useEffect(() => {
    if (signedIn && allowed && userId) void registerThisPhone();
  }, [signedIn, allowed, userId]);

  return null;
}
