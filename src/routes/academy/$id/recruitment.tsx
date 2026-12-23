import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Recruitment = lazy(() => import("@/pages/academy/Recruitment"));

export const Route = createFileRoute("/academy/$id/recruitment")({
  component: () => (
    <ProtectedRoute><Page name="Recruitment"><Recruitment /></Page></ProtectedRoute>
  ),
});
