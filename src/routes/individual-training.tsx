import { createFileRoute, redirect } from "@tanstack/react-router";

/** Players' plans are part of Training now; links to a player here still open that player. */
export const Route = createFileRoute("/individual-training")({
  beforeLoad: ({ search }) => {
    const player = (search as { player?: unknown }).player;
    throw redirect({ to: "/training", search: (typeof player === "string" ? { player } : {}) as never, replace: true });
  },
});
