import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const TeamManagement = lazy(() => import("@/pages/TeamManagement"));
const TeamSettingsMobile = lazy(() => import("@/pages/TeamSettingsMobile"));

export const Route = createFileRoute("/team-settings/$id")({
  component: () => (
    <ProtectedRoute><Page name="Team Settings"><ResponsiveRoute desktopComponent={<TeamManagement />} mobileComponent={<TeamSettingsMobile />} /></Page></ProtectedRoute>
  ),
});
