import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Joining = lazy(() => import("@/pages/Joining"));

export const Route = createFileRoute("/joining")({
  component: () => (
    <ProtectedRoute><Page name="Joining form"><Joining /></Page></ProtectedRoute>
  ),
});
