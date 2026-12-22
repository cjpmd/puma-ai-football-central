import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const LogRPE = lazy(() => import("@/pages/LogRPE"));

export const Route = createFileRoute("/log-rpe/$token")({
  component: () => (
    <Page name="Log RPE"><LogRPE /></Page>
  ),
});
