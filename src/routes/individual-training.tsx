import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const IndividualTraining = lazy(() => import("@/pages/IndividualTraining"));
const IndividualTrainingMobile = lazy(() => import("@/pages/IndividualTrainingMobile"));

export const Route = createFileRoute("/individual-training")({
  component: () => (
    <ProtectedRoute><Page name="Individual Training"><ResponsiveRoute desktopComponent={<IndividualTraining />} mobileComponent={<IndividualTrainingMobile />} /></Page></ProtectedRoute>
  ),
});
