import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Checks = lazy(() => import("@/pages/academy/Checks"));

export const Route = createFileRoute("/academy/$id/checks")({
  component: () => (
    <ProtectedRoute><Page name="Checks"><Checks /></Page></ProtectedRoute>
  ),
});
