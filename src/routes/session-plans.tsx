import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const SessionPlans = lazy(() => import("@/pages/SessionPlans"));

export const Route = createFileRoute("/session-plans")({
  component: () => (
    <ProtectedRoute><Page name="Session Plans"><SessionPlans /></Page></ProtectedRoute>
  ),
});
