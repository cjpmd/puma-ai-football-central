import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Notices = lazy(() => import("@/pages/academy/Notices"));

export const Route = createFileRoute("/academy/$id/notices")({
  component: () => (
    <ProtectedRoute><Page name="Notices"><Notices /></Page></ProtectedRoute>
  ),
});
