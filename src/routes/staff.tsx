import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const StaffManagement = lazy(() => import("@/pages/StaffManagement"));
const StaffManagementMobile = lazy(() => import("@/pages/StaffManagementMobile"));

export const Route = createFileRoute("/staff")({
  component: () => (
    <ProtectedRoute><Page name="Staff"><ResponsiveRoute desktopComponent={<StaffManagement />} mobileComponent={<StaffManagementMobile />} /></Page></ProtectedRoute>
  ),
});
