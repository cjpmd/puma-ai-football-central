import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Trip = lazy(() => import("@/pages/trips/Trip"));

export const Route = createFileRoute("/trips/$id/")({
  component: () => (
    <ProtectedRoute><Page name="Trip"><Trip /></Page></ProtectedRoute>
  ),
});
