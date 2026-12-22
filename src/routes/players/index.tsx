import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const PlayerManagement = lazy(() => import("@/pages/PlayerManagement"));
const PlayerManagementMobile = lazy(() => import("@/pages/PlayerManagementMobile"));

export const Route = createFileRoute("/players/")({
  component: () => (
    <ProtectedRoute><Page name="Players"><ResponsiveRoute desktopComponent={<PlayerManagement />} mobileComponent={<PlayerManagementMobile />} /></Page></ProtectedRoute>
  ),
});
