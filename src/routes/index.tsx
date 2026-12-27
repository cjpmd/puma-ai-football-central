import { createFileRoute, redirect } from "@tanstack/react-router";

import frontPage from "@/site/front-page.html?raw";

// The public front page is a page of its own, not a screen of the app: visitors shouldn't have to load the app to read it.
// Its own script sends anyone signed in, on the home-screen app or coming from a sign-in email on to /auth.
const answer = (body: string | null) =>
  new Response(body, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" },
  });

export const Route = createFileRoute("/")({
  server: {
    handlers: {
      GET: () => answer(frontPage),
      HEAD: () => answer(null),
    },
  },
  // Reached only when the app itself moves to "/", which is never to read the front page.
  beforeLoad: () => {
    throw redirect({ to: "/auth", replace: true });
  },
});
