import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const SquadStaffPage = lazy(() => import("@/pages/SquadStaffPage"));

export const Route = createFileRoute("/players/staff")({
  component: () => (
    <ProtectedRoute><Page name="Staff"><SquadStaffPage /></Page></ProtectedRoute>
  ),
});
