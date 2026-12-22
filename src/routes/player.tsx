import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const ChildProgress = lazy(() => import("@/pages/ChildProgress"));
const PlayerMobile = lazy(() => import("@/pages/PlayerMobile"));

export const Route = createFileRoute("/player")({
  component: () => (
    <ProtectedRoute><Page name="Player"><ResponsiveRoute desktopComponent={<ChildProgress />} mobileComponent={<PlayerMobile />} /></Page></ProtectedRoute>
  ),
});
