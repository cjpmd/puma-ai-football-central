import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const DrillBuilder = lazy(() => import("@/pages/DrillBuilder"));

export const Route = createFileRoute("/drill-builder")({
  component: () => (
    <ProtectedRoute><Page name="Drill builder"><DrillBuilder /></Page></ProtectedRoute>
  ),
});
