import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const AdminPlayStyles = lazy(() => import("@/pages/AdminPlayStyles"));
const AdminPlayStylesMobile = lazy(() => import("@/pages/AdminPlayStylesMobile"));

export const Route = createFileRoute("/admin/play-styles")({
  component: () => (
    <ProtectedRoute><Page name="Play Styles"><ResponsiveRoute desktopComponent={<AdminPlayStyles />} mobileComponent={<AdminPlayStylesMobile />} /></Page></ProtectedRoute>
  ),
});
