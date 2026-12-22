import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const Analytics = lazy(() => import("@/pages/Analytics"));
const MyTeamMobile = lazy(() => import("@/pages/MyTeamMobile"));

export const Route = createFileRoute("/my-team")({
  component: () => (
    <ProtectedRoute><Page name="My Team"><ResponsiveRoute desktopComponent={<Analytics />} mobileComponent={<MyTeamMobile />} /></Page></ProtectedRoute>
  ),
});
