import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const School = lazy(() => import("@/pages/academy/School"));

export const Route = createFileRoute("/academy/$id/school")({
  component: () => (
    <ProtectedRoute><Page name="School and life"><School /></Page></ProtectedRoute>
  ),
});
