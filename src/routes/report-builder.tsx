import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const ReportBuilder = lazy(() => import("@/pages/ReportBuilder"));

export const Route = createFileRoute("/report-builder")({
  component: () => (
    <ProtectedRoute><Page name="Report Builder"><ReportBuilder /></Page></ProtectedRoute>
  ),
});
