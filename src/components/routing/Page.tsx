import { Suspense, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/routing/ErrorBoundary";
import { PageSkeleton } from "@/components/routing/PageSkeleton";

/** Per-page error boundary + lazy-load fallback (moved from App.tsx). */
export const Page = ({ children, name }: { children: ReactNode; name?: string }) => (
  <ErrorBoundary {...(name !== undefined ? { pageName: name } : {})}>
    <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
  </ErrorBoundary>
);
