import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const SquadGrid = lazy(() => import("@/pages/SquadGrid"));

export const Route = createFileRoute("/squad-grid")({
  component: () => (
    <ProtectedRoute><Page name="Squad Grid"><SquadGrid /></Page></ProtectedRoute>
  ),
});
