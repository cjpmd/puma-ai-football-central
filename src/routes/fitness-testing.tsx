import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const FitnessTesting = lazy(() => import("@/pages/FitnessTesting"));

export const Route = createFileRoute("/fitness-testing")({
  component: () => (
    <ProtectedRoute><Page name="Fitness Testing"><FitnessTesting /></Page></ProtectedRoute>
  ),
});
