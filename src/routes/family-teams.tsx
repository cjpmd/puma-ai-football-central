import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const FamilyTeams = lazy(() => import("@/pages/FamilyTeams"));

export const Route = createFileRoute("/family-teams")({
  component: () => (
    <ProtectedRoute><Page name="Children and teams"><FamilyTeams /></Page></ProtectedRoute>
  ),
});
