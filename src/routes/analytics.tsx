import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const Analytics = lazy(() => import("@/pages/Analytics"));
const AnalyticsMobile = lazy(() => import("@/pages/AnalyticsMobile"));

export const Route = createFileRoute("/analytics")({
  component: () => (
    <ProtectedRoute><Page name="Analytics"><ResponsiveRoute desktopComponent={<Analytics />} mobileComponent={<AnalyticsMobile />} /></Page></ProtectedRoute>
  ),
});
