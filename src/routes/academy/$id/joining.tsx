import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Joining = lazy(() => import("@/pages/academy/Joining"));

export const Route = createFileRoute("/academy/$id/joining")({
  component: () => (
    <ProtectedRoute><Page name="Joining"><Joining /></Page></ProtectedRoute>
  ),
});
