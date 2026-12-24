import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Playing = lazy(() => import("@/pages/academy/Playing"));

export const Route = createFileRoute("/academy/$id/playing")({
  component: () => (
    <ProtectedRoute><Page name="Playing time"><Playing /></Page></ProtectedRoute>
  ),
});
