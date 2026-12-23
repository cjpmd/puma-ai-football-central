import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Trips = lazy(() => import("@/pages/trips/Trips"));

export const Route = createFileRoute("/trips/")({
  component: () => (
    <ProtectedRoute><Page name="Trips away"><Trips /></Page></ProtectedRoute>
  ),
});
