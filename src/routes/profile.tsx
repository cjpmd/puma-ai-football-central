import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const UserProfile = lazy(() => import("@/pages/UserProfile"));

export const Route = createFileRoute("/profile")({
  component: () => (
    <ProtectedRoute><Page name="Profile"><UserProfile /></Page></ProtectedRoute>
  ),
});
