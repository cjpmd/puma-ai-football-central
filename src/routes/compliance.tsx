import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Compliance = lazy(() => import("@/pages/Compliance"));

export const Route = createFileRoute("/compliance")({
  component: () => (
    <ProtectedRoute><Page name="Compliance"><Compliance /></Page></ProtectedRoute>
  ),
});
