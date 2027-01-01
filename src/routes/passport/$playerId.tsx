import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const Passport = lazy(() => import("@/pages/academy/Passport"));

export const Route = createFileRoute("/passport/$playerId")({
  component: () => (
    <ProtectedRoute><Page name="Development passport"><Passport /></Page></ProtectedRoute>
  ),
});
