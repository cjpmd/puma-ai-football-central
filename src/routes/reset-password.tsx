import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ResponsiveRoute } from "@/components/routing/ResponsiveRoute";
import { Page } from "@/components/routing/Page";

const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
const ResetPasswordMobile = lazy(() => import("@/pages/ResetPasswordMobile"));

export const Route = createFileRoute("/reset-password")({
  component: () => (
    <Page name="Reset Password"><ResponsiveRoute desktopComponent={<ResetPassword />} mobileComponent={<ResetPasswordMobile />} /></Page>
  ),
});
