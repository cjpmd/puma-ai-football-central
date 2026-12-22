import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const EmailTestPage = lazy(() => import("@/pages/EmailTestPage"));

export const Route = createFileRoute("/email-test")({
  component: () => (
    <Page><EmailTestPage /></Page>
  ),
});
