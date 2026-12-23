import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { Page } from "@/components/routing/Page";

const ReviewMeeting = lazy(() => import("@/pages/academy/ReviewMeeting"));

export const Route = createFileRoute("/academy/$id/reviews/$reviewId")({
  component: () => (
    <ProtectedRoute><Page name="Review"><ReviewMeeting /></Page></ProtectedRoute>
  ),
});
