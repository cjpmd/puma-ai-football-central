import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Wellbeing = lazy(() => import("@/pages/academy/Wellbeing"));

export const Route = createFileRoute("/academy/$id/wellbeing")({
  component: () => (
    <ProtectedRoute><Page name="Wellbeing"><Wellbeing /></Page></ProtectedRoute>
  ),
});
