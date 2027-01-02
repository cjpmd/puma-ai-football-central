import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Performance = lazy(() => import("@/pages/Performance"));

export const Route = createFileRoute("/performance")({
  component: () => (
    <ProtectedRoute><Page name="Performance"><Performance /></Page></ProtectedRoute>
  ),
});
