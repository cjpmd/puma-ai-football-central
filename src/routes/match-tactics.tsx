import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const MatchTactics = lazy(() => import("@/pages/MatchTactics"));

export const Route = createFileRoute("/match-tactics")({
  component: () => (
    <ProtectedRoute><Page name="Match tactics"><MatchTactics /></Page></ProtectedRoute>
  ),
});
