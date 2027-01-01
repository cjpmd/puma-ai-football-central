import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Report = lazy(() => import("@/pages/academy/Report"));

export const Route = createFileRoute("/academy/$id/report")({
  component: () => (
    <ProtectedRoute><Page name="Report"><Report /></Page></ProtectedRoute>
  ),
});
