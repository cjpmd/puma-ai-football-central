import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const YearMove = lazy(() => import("@/pages/academy/YearMove"));

export const Route = createFileRoute("/academy/$id/yearmove")({
  component: () => (
    <ProtectedRoute><Page name="End of year"><YearMove /></Page></ProtectedRoute>
  ),
});
