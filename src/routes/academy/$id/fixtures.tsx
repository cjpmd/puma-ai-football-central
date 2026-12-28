import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Fixtures = lazy(() => import("@/pages/academy/Fixtures"));

export const Route = createFileRoute("/academy/$id/fixtures")({
  component: () => (
    <ProtectedRoute><Page name="Academy fixtures"><Fixtures /></Page></ProtectedRoute>
  ),
});
