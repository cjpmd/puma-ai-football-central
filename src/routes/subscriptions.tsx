import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const SubscriptionManagement = lazy(() => import("@/pages/SubscriptionManagement"));
const SubscriptionManagementMobile = lazy(() => import("@/pages/SubscriptionManagementMobile"));

export const Route = createFileRoute("/subscriptions")({
  component: () => (
    <ProtectedRoute><Page name="Subscriptions"><ResponsiveRoute desktopComponent={<SubscriptionManagement />} mobileComponent={<SubscriptionManagementMobile />} /></Page></ProtectedRoute>
  ),
});
