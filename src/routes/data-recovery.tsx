import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const DataRecovery = lazy(() => import("@/pages/DataRecovery"));

export const Route = createFileRoute("/data-recovery")({
  component: () => (
    <Page><DataRecovery /></Page>
  ),
});
