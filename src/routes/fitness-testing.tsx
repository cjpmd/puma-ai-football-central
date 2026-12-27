import { createFileRoute, redirect } from "@tanstack/react-router";

/** Fitness tests are part of the academy now, under Body. */
export const Route = createFileRoute("/fitness-testing")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard", replace: true });
  },
});
