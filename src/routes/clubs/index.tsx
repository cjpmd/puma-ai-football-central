import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const ClubManagement = lazy(() => import("@/pages/ClubManagement").then(m => ({ default: m.ClubManagement })));
const ClubManagementMobile = lazy(() => import("@/pages/ClubManagementMobile"));

export const Route = createFileRoute("/clubs/")({
  component: () => (
    <ProtectedRoute><Page name="Clubs"><ResponsiveRoute desktopComponent={<ClubManagement />} mobileComponent={<ClubManagementMobile />} /></Page></ProtectedRoute>
  ),
});
