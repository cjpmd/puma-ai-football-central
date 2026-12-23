import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const TripPack = lazy(() => import("@/pages/trips/TripPack"));

export const Route = createFileRoute("/trips/$id/pack")({
  component: () => (
    <ProtectedRoute><Page name="Trip pack"><TripPack /></Page></ProtectedRoute>
  ),
});
