import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Curriculum = lazy(() => import("@/pages/academy/Curriculum"));

export const Route = createFileRoute("/academy/$id/curriculum")({
  component: () => (
    <ProtectedRoute><Page name="Curriculum"><Curriculum /></Page></ProtectedRoute>
  ),
});
