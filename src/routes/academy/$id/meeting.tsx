import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Meeting = lazy(() => import("@/pages/academy/Meeting"));

export const Route = createFileRoute("/academy/$id/meeting")({
  component: () => (
    <ProtectedRoute><Page name="Staff meeting"><Meeting /></Page></ProtectedRoute>
  ),
});
