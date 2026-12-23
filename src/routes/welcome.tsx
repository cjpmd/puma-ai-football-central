import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Welcome = lazy(() => import("@/pages/Welcome"));

export const Route = createFileRoute("/welcome")({
  component: () => (
    <ProtectedRoute><Page name="Welcome"><Welcome /></Page></ProtectedRoute>
  ),
});
