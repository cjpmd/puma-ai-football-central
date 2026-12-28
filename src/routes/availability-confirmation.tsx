import { createFileRoute, redirect } from "@tanstack/react-router";

/** Where old emails pointed. Replies are given on the event itself. */
export const Route = createFileRoute("/availability-confirmation")({
  beforeLoad: () => {
    throw redirect({ to: "/calendar", replace: true });
  },
});
