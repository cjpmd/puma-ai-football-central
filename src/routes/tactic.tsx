import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Tactic = lazy(() => import("@/pages/Tactic"));

export const Route = createFileRoute("/tactic")({
  component: () => (
    <ProtectedRoute><Page name="Tactic"><Tactic /></Page></ProtectedRoute>
  ),
});
