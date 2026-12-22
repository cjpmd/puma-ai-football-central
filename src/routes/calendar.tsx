import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const CalendarEvents = lazy(() => import("@/pages/CalendarEvents"));
const CalendarEventsMobile = lazy(() => import("@/pages/CalendarEventsMobile"));

export const Route = createFileRoute("/calendar")({
  component: () => (
    <ProtectedRoute><Page name="Calendar"><ResponsiveRoute desktopComponent={<CalendarEvents />} mobileComponent={<CalendarEventsMobile />} /></Page></ProtectedRoute>
  ),
});
