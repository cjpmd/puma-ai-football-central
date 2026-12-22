import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const GameDayMobile = lazy(() => import("@/pages/GameDayMobile"));

export const Route = createFileRoute("/game-day/$eventId")({
  component: () => (
    <ProtectedRoute><Page name="Game Day"><GameDayMobile /></Page></ProtectedRoute>
  ),
});
