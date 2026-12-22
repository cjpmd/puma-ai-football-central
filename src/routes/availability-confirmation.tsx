import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const AvailabilityConfirmation = lazy(() => import("@/pages/AvailabilityConfirmation"));

export const Route = createFileRoute("/availability-confirmation")({
  component: () => (
    <Page><AvailabilityConfirmation /></Page>
  ),
});
