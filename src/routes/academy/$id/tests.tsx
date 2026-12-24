import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Tests = lazy(() => import("@/pages/academy/Tests"));

export const Route = createFileRoute("/academy/$id/tests")({
  component: () => (
    <ProtectedRoute><Page name="Fitness tests"><Tests /></Page></ProtectedRoute>
  ),
});
