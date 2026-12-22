import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const UserManagement = lazy(() => import("@/pages/UserManagement"));
const UserManagementMobile = lazy(() => import("@/pages/UserManagementMobile"));

export const Route = createFileRoute("/users")({
  component: () => (
    <ProtectedRoute><Page name="Users"><ResponsiveRoute desktopComponent={<UserManagement />} mobileComponent={<UserManagementMobile />} /></Page></ProtectedRoute>
  ),
});
