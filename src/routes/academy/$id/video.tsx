import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Video = lazy(() => import("@/pages/academy/Video"));

export const Route = createFileRoute("/academy/$id/video")({
  component: () => (
    <ProtectedRoute><Page name="Video"><Video /></Page></ProtectedRoute>
  ),
});
