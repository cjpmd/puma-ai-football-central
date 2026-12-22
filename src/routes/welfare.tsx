import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Welfare = lazy(() => import("@/pages/Welfare"));

export const Route = createFileRoute("/welfare")({
  component: () => (
    <ProtectedRoute><Page name="Welfare"><Welfare /></Page></ProtectedRoute>
  ),
});
