import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Overview = lazy(() => import("@/pages/academy/Overview"));

export const Route = createFileRoute("/academy/$id/")({
  component: () => (
    <ProtectedRoute><Page name="Academy"><Overview /></Page></ProtectedRoute>
  ),
});
