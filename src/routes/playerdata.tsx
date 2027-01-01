import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const PlayerData = lazy(() => import("@/pages/PlayerData"));

export const Route = createFileRoute("/playerdata")({
  component: () => (
    <ProtectedRoute><Page name="PlayerData"><PlayerData /></Page></ProtectedRoute>
  ),
});
