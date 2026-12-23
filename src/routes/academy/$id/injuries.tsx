import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Injuries = lazy(() => import("@/pages/academy/Injuries"));

export const Route = createFileRoute("/academy/$id/injuries")({
  component: () => (
    <ProtectedRoute><Page name="Injuries"><Injuries /></Page></ProtectedRoute>
  ),
});
