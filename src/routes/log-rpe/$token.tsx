import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const LogRPE = lazy(() => import("@/pages/LogRPE"));

export const Route = createFileRoute("/log-rpe/$token")({
  component: () => (
    <ProtectedRoute><Page name="Log a session"><LogRPE /></Page></ProtectedRoute>
  ),
});
