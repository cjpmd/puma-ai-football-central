import { createFileRoute, redirect } from "@tanstack/react-router";

// Links in old messages. Replies are given on the event itself, where each child has their own buttons.
export const Route = createFileRoute("/availability-confirmation")({
  beforeLoad: ({ search }) => {
    const eventId = (search as { eventId?: string }).eventId;
    throw redirect({ href: eventId ? `/calendar?eventId=${encodeURIComponent(eventId)}` : "/calendar", replace: true });
  },
});
