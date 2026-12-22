import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const Auth = lazy(() => import("@/pages/Auth"));
const AuthMobile = lazy(() => import("@/pages/AuthMobile"));

export const Route = createFileRoute("/auth")({
  component: () => (
    <Page name="Auth"><ResponsiveRoute desktopComponent={<Auth />} mobileComponent={<AuthMobile />} /></Page>
  ),
});
