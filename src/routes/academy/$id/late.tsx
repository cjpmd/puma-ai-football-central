import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Late = lazy(() => import("@/pages/academy/Late"));

export const Route = createFileRoute("/academy/$id/late")({
  component: () => (
    <ProtectedRoute><Page name="Late developers"><Late /></Page></ProtectedRoute>
  ),
});
