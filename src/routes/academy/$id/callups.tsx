import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const CallUps = lazy(() => import("@/pages/academy/CallUps"));

export const Route = createFileRoute("/academy/$id/callups")({
  component: () => (
    <ProtectedRoute><Page name="Call-ups"><CallUps /></Page></ProtectedRoute>
  ),
});
