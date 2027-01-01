import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Staff = lazy(() => import("@/pages/academy/Staff"));

export const Route = createFileRoute("/academy/$id/staff")({
  component: () => (
    <ProtectedRoute>
      <Page name="Staff">
        <Staff />
      </Page>
    </ProtectedRoute>
  ),
});
