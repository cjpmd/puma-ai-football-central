import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const ClubManagement = lazy(() => import("@/pages/ClubManagement").then(m => ({ default: m.ClubManagement })));
const ClubDetailsMobile = lazy(() => import("@/pages/ClubDetailsMobile"));

export const Route = createFileRoute("/clubs/$id")({
  component: () => (
    <ProtectedRoute><Page name="Club Details"><ResponsiveRoute desktopComponent={<ClubManagement />} mobileComponent={<ClubDetailsMobile />} /></Page></ProtectedRoute>
  ),
});
