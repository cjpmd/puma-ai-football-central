import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Steps = lazy(() => import("@/pages/academy/Steps"));

export const Route = createFileRoute("/academy/$id/steps")({
  component: () => (
    <ProtectedRoute><Page name="First-team steps"><Steps /></Page></ProtectedRoute>
  ),
});
