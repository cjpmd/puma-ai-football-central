import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const AccountLinking = lazy(() => import("@/pages/AccountLinking"));

export const Route = createFileRoute("/account-linking")({
  component: () => (
    <Page name="Account Linking"><AccountLinking /></Page>
  ),
});
