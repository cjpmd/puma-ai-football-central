import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Settings = lazy(() => import("@/pages/Settings"));

export const Route = createFileRoute("/settings")({
  component: () => (
    <ProtectedRoute><Page name="Settings"><Settings /></Page></ProtectedRoute>
  ),
});
