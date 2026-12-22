import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const AcademyDashboard = lazy(() => import("@/pages/AcademyDashboard"));
const AcademyDashboardMobile = lazy(() => import("@/pages/mobile/AcademyDashboardMobile"));

export const Route = createFileRoute("/academy/$id")({
  component: () => (
    <ProtectedRoute><Page name="Academy"><ResponsiveRoute desktopComponent={<AcademyDashboard />} mobileComponent={<AcademyDashboardMobile />} /></Page></ProtectedRoute>
  ),
});
