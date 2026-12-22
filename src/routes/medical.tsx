import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Medical = lazy(() => import("@/pages/Medical"));

export const Route = createFileRoute("/medical")({
  component: () => (
    <ProtectedRoute><Page name="Medical"><Medical /></Page></ProtectedRoute>
  ),
});
