import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Growth = lazy(() => import("@/pages/academy/Growth"));

export const Route = createFileRoute("/academy/$id/growth")({
  component: () => (
    <ProtectedRoute><Page name="Growth and load"><Growth /></Page></ProtectedRoute>
  ),
});
