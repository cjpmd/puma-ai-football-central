import { QueryClient, QueryCache, MutationCache } from "@tanstack/react-query";
import * as Sentry from "@sentry/react";
import { logger } from "@/lib/logger";
import { applyPersistedQueryDefaults } from "@/lib/queryPersister";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

const isAuthExpiredError = (error: unknown): boolean => {
  const err = error as { status?: number; code?: string; message?: string } | null;
  return (
    err?.status === 401 ||
    err?.code === "PGRST301" ||
    /jwt expired|invalid jwt/i.test(err?.message ?? "")
  );
};

const handleGlobalQueryError = (error: unknown, source: "query" | "mutation") => {
  logger.error(`[react-query] unhandled ${source} error:`, error);
  Sentry.captureException(error, { tags: { source: `react-query-${source}` } });
  if (isAuthExpiredError(error) && typeof window !== "undefined") {
    // AuthContext listens for this and clears the session with a redirect
    window.dispatchEvent(new Event("auth:session-expired"));
  }
};

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => handleGlobalQueryError(error, "query"),
    }),
    mutationCache: new MutationCache({
      onError: (error) => handleGlobalQueryError(error, "mutation"),
    }),
    defaultOptions: {
      queries: {
        staleTime: 5 * 60_000, // 5 minutes — cached screens feel instant
        gcTime: 30 * 60_000, // 30 minutes in memory between navigations
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
  applyPersistedQueryDefaults(queryClient);

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
