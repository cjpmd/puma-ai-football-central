import { lazy, useEffect, useState, type ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import {
  PersistQueryClientProvider,
  type PersistQueryClientProviderProps,
} from "@tanstack/react-query-persist-client";
import {
  ClientOnly,
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Capacitor } from "@capacitor/core";
import * as Sentry from "@sentry/react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { AuthorizationProvider } from "@/contexts/AuthorizationContext";
import { SmartViewProvider } from "@/contexts/SmartViewContext";
import { ClubProvider } from "@/contexts/ClubContext";
import { TeamProvider } from "@/contexts/TeamContext";
import { ErrorBoundary } from "@/components/routing/ErrorBoundary";
import { PageSkeleton } from "@/components/routing/PageSkeleton";
import { Page } from "@/components/routing/Page";
import { PWAInstallPrompt } from "@/components/pwa/PWAInstallPrompt";
import { PWAUpdatePrompt } from "@/components/pwa/PWAUpdatePrompt";
import { SplashScreen } from "@/components/pwa/SplashScreen";
import { persistOptions } from "@/lib/queryPersister";
import { usePrefetch } from "@/hooks/usePrefetch";
import { usePerformanceMonitor, logBundleLoadTime } from "@/lib/performanceMonitor";
import { setupNativeStatusBar } from "@/lib/nativeStatusBar";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import appCss from "../styles.css?url";

const NotFound = lazy(() => import("@/pages/NotFound"));

// ported from main.tsx
// Browser-only start-up: error tracking, global async error capture, load timing,
// native status bar, and removal of stale service workers on native / preview hosts.
if (typeof window !== "undefined") {
  // DSN is injected via VITE_SENTRY_DSN. If unset, Sentry initialises in no-op mode.
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    enabled: import.meta.env.PROD,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        // Mask all text/inputs to avoid capturing PII (player names, etc.)
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
    tracesSampleRate: 0.2,
    replaysSessionSampleRate: 0.05,
    replaysOnErrorSampleRate: 1.0,
    tracePropagationTargets: [/supabase\.co/],
    beforeSend(event) {
      // Strip auth tokens from breadcrumbs before sending
      if (event.request?.headers) {
        delete event.request.headers["Authorization"];
      }
      return event;
    },
  });

  window.addEventListener("unhandledrejection", (event) => {
    console.error("[unhandledrejection]", event.reason);
    Sentry.captureException(event.reason ?? new Error("Unhandled promise rejection"), {
      mechanism: { type: "onunhandledrejection", handled: false },
    });
  });

  window.addEventListener("error", (event) => {
    if (event.error) {
      Sentry.captureException(event.error, {
        mechanism: { type: "onerror", handled: false },
      });
    }
  });

  logBundleLoadTime();

  void setupNativeStatusBar();

  // Native builds, the editor iframe and preview hosts must not keep a service worker.
  // (Registration on the public web is not ported — see the migration notes.)
  const isInIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const isPreviewHost =
    window.location.hostname.includes("id-preview--") ||
    window.location.hostname.includes("lovableproject.com");
  if ("serviceWorker" in navigator && (Capacitor.isNativePlatform() || isInIframe || isPreviewHost)) {
    void (async () => {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
      } catch {
        // Nothing actionable
      }
    })();
  }
}

const TITLE = "Origin Sports | Football Team Management Platform";
const DESCRIPTION = "Comprehensive platform for managing football teams and clubs";
const OG_IMAGE = "https://lovable.dev/opengraph-image-p98pqg.png";

const splash = (file: string, w: number, h: number, ratio: number) => ({
  rel: "apple-touch-startup-image",
  href: `/pwa-icons/${file}`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover",
      },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "Origin Sports" },
      { name: "theme-color", content: "#120823" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Origin Sports" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:image", content: OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@origin_sports" },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@100;200;300;400;500;600;700;800;900&display=swap",
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "icon", type: "image/png", sizes: "16x16", href: "/favicon-16.png" },
      { rel: "apple-touch-icon", href: "/pwa-icons/apple-icon-180.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      splash("apple-splash-2048-2732.png", 1024, 1366, 2),
      splash("apple-splash-1668-2388.png", 834, 1194, 2),
      splash("apple-splash-1536-2048.png", 768, 1024, 2),
      splash("apple-splash-1125-2436.png", 375, 812, 3),
      splash("apple-splash-1242-2688.png", 414, 896, 3),
      splash("apple-splash-750-1334.png", 375, 667, 2),
      splash("apple-splash-640-1136.png", 320, 568, 2),
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: () => (
    <Page>
      <NotFound />
    </Page>
  ),
  errorComponent: RootErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <div id="root">{children}</div>
        <Scripts />
      </body>
    </html>
  );
}

function AppContent() {
  const [showSplash, setShowSplash] = useState(() => !sessionStorage.getItem("splashShown"));
  const handleSplashComplete = () => {
    sessionStorage.setItem("splashShown", "true");
    setShowSplash(false);
  };
  usePrefetch();
  usePerformanceMonitor();

  return (
    <>
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
      <Outlet />
      <PWAInstallPrompt />
      <PWAUpdatePrompt />
    </>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // The whole app depends on browser storage (session, team, offline cache), so it
  // renders in the browser only — the same behaviour it had before the upgrade.
  return (
    <ErrorBoundary pageName="App">
      <ClientOnly fallback={<PageSkeleton />}>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions as PersistQueryClientProviderProps["persistOptions"]}
        >
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <AuthProvider>
              <AuthorizationProvider>
                <ClubProvider>
                  <TeamProvider>
                    <SmartViewProvider>
                      <AppContent />
                    </SmartViewProvider>
                  </TeamProvider>
                </ClubProvider>
              </AuthorizationProvider>
            </AuthProvider>
          </TooltipProvider>
        </PersistQueryClientProvider>
      </ClientOnly>
    </ErrorBoundary>
  );
}

function RootErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground">
      <h1 className="text-2xl font-semibold">This page didn't load</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Something went wrong on our side. You can try again or head back home.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
        <a
          href="/"
          className="rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground"
        >
          Go home
        </a>
      </div>
    </div>
  );
}
