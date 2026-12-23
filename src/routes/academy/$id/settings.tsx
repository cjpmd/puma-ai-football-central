import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const AcademySettings = lazy(() => import("@/pages/academy/AcademySettings"));

export const Route = createFileRoute("/academy/$id/settings")({
  component: () => (
    <ProtectedRoute><Page name="Academy settings"><AcademySettings /></Page></ProtectedRoute>
  ),
});
