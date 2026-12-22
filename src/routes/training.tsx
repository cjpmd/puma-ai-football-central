import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const Training = lazy(() => import("@/pages/Training"));
const TrainingMobile = lazy(() => import("@/pages/TrainingMobile"));

export const Route = createFileRoute("/training")({
  component: () => (
    <ProtectedRoute><Page name="Training"><ResponsiveRoute desktopComponent={<Training />} mobileComponent={<TrainingMobile />} /></Page></ProtectedRoute>
  ),
});
