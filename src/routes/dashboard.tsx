import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const Dashboard = lazy(() => import("@/pages/Dashboard"));
const DashboardMobile = lazy(() => import("@/pages/DashboardMobile"));

export const Route = createFileRoute("/dashboard")({
  component: () => (
    <ProtectedRoute><Page name="Dashboard"><ResponsiveRoute desktopComponent={<Dashboard />} mobileComponent={<DashboardMobile />} /></Page></ProtectedRoute>
  ),
});
