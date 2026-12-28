import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Teams = lazy(() => import("@/pages/academy/Teams"));

export const Route = createFileRoute("/academy/$id/teams")({
  component: () => (
    <ProtectedRoute><Page name="Academy teams"><Teams /></Page></ProtectedRoute>
  ),
});
