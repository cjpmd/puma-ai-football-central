import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const ChildProgress = lazy(() => import("@/pages/ChildProgress"));
const ChildProgressMobile = lazy(() => import("@/pages/ChildProgressMobile"));

export const Route = createFileRoute("/child-progress")({
  component: () => (
    <ProtectedRoute><Page name="Child Progress"><ResponsiveRoute desktopComponent={<ChildProgress />} mobileComponent={<ChildProgressMobile />} /></Page></ProtectedRoute>
  ),
});
