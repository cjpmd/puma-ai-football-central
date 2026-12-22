import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const PlayerProfile = lazy(() => import("@/pages/PlayerProfile"));

export const Route = createFileRoute("/players/$id")({
  component: () => (
    <ProtectedRoute><Page name="Player Profile"><PlayerProfile /></Page></ProtectedRoute>
  ),
});
