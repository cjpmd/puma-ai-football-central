import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const TeamManagement = lazy(() => import("@/pages/TeamManagement"));
const TeamManagementMobile = lazy(() => import("@/pages/TeamManagementMobile"));

export const Route = createFileRoute("/teams")({
  component: () => (
    <ProtectedRoute><Page name="Teams"><ResponsiveRoute desktopComponent={<TeamManagement />} mobileComponent={<TeamManagementMobile />} /></Page></ProtectedRoute>
  ),
});
