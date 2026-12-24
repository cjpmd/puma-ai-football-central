import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Mind = lazy(() => import("@/pages/academy/Mind"));

export const Route = createFileRoute("/academy/$id/mind")({
  component: () => (
    <ProtectedRoute><Page name="Mind skills"><Mind /></Page></ProtectedRoute>
  ),
});
