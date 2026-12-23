import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Players = lazy(() => import("@/pages/academy/Players"));

export const Route = createFileRoute("/academy/$id/players/")({
  component: () => (
    <ProtectedRoute><Page name="Academy players"><Players /></Page></ProtectedRoute>
  ),
});
