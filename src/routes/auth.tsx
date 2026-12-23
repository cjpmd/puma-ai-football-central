import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const Auth = lazy(() => import("@/pages/Auth"));

export const Route = createFileRoute("/auth")({
  component: () => (
    <Page name="Auth"><Auth /></Page>
  ),
});
