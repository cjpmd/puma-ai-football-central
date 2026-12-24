import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Coaches = lazy(() => import("@/pages/academy/Coaches"));

export const Route = createFileRoute("/academy/$id/coaches")({
  component: () => (
    <ProtectedRoute><Page name="Coaches"><Coaches /></Page></ProtectedRoute>
  ),
});
