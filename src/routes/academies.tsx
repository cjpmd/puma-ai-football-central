import { createFileRoute } from "@tanstack/react-router";

import page from "@/site/academies.html?raw";

// A page of its own for the people who run academies, like the front page (see routes/index.tsx). It opens for everyone,
// signed in or not: heads of academy pass its address on to colleagues.
const answer = (body: string | null) =>
  new Response(body, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
    },
  });

export const Route = createFileRoute("/academies")({
  server: {
    handlers: {
      GET: () => answer(page),
      HEAD: () => answer(null),
    },
  },
});
