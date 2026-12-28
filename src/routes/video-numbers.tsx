import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const VideoNumbers = lazy(() => import("@/pages/VideoNumbers"));

export const Route = createFileRoute("/video-numbers")({
  component: () => (
    <ProtectedRoute><Page name="Video and numbers"><VideoNumbers /></Page></ProtectedRoute>
  ),
});
