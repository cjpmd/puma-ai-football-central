import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Training = lazy(() => import("@/pages/academy/Training"));

export const Route = createFileRoute("/academy/$id/training")({
  component: () => (
    <ProtectedRoute><Page name="Training"><Training /></Page></ProtectedRoute>
  ),
});
