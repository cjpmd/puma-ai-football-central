import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Scouting = lazy(() => import("@/pages/Scouting"));

export const Route = createFileRoute("/scouting")({
  component: () => (
    <ProtectedRoute><Page name="Scouting"><Scouting /></Page></ProtectedRoute>
  ),
});
