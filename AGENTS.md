# Architecture notes

- The web app runs on TanStack Start with file-based routes in `src/routes/` (one file per URL; `src/routeTree.gen.ts` is generated). Why: migrated from Vite + React Router so a native mobile app can live beside it.
- Routing imports go through `@/lib/router-compat` (React Router call conventions over TanStack Router), not `react-router-dom`. Why: keeps the existing call sites working and type-checked.
- The whole app tree renders client-side only (`ClientOnly` in `src/routes/__root.tsx`). Why: session, team context and the offline query cache all live in browser storage.
- Styling is Tailwind v4, configured in `src/styles.css` (`@theme inline`), with no `tailwind.config.ts`. Colour variables stay HSL triplets wrapped as `hsl(var(--x))` in `@theme`.
- Sign-in protection is `<ProtectedRoute>` wrapped around the page in each route file, never in `__root.tsx`.
- Server-side logic stays in Supabase edge functions (`supabase/functions/`). Why: installed phone builds and a database schedule call them at fixed addresses.
- No new edge functions: existing ones are edited in place, new server work is a TanStack server route, and a step needing more authority than the signed-in person has is a `SECURITY DEFINER` database function that acts only on `auth.uid()`. Why: this workspace cannot create edge functions and holds no service key.
- TypeScript is strict; fix type errors at the call site, never with `@ts-nocheck`.
- The native iPhone and Android app is the Expo app under `expo/`; it replaces the Capacitor wrapper builds. Its data goes through typed operations declared in the public API routes folder (expo-backend-api skill), never direct table calls from phone code. Why: installed builds keep calling what they shipped with.
- A player's name is shown in the form their team chose (Team settings, "Player names shown as"). On the website call `shownName(player)` from `@/lib/playerNames`; in phone operations use `playerNames()` from `@/lib/phone-data.server`. The stored full name is only for forms that change it, searching and saving. Why: clubs hide children's surnames; `src/test/player-names.test.ts` fails when a screen skips it.
