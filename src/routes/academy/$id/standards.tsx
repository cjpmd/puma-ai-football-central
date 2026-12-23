import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Standards = lazy(() => import("@/pages/academy/Standards"));

export const Route = createFileRoute("/academy/$id/standards")({
  component: () => (
    <ProtectedRoute><Page name="Standards"><Standards /></Page></ProtectedRoute>
  ),
});
