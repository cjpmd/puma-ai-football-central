import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const PlayerRecord = lazy(() => import("@/pages/academy/PlayerRecord"));

export const Route = createFileRoute("/academy/$id/players/$playerId")({
  component: () => (
    <ProtectedRoute><Page name="Player record"><PlayerRecord /></Page></ProtectedRoute>
  ),
});
