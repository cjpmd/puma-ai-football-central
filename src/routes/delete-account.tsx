import { lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Page } from "@/components/routing/Page";

const DeleteAccount = lazy(() => import("@/pages/DeleteAccount"));
const DESCRIPTION = "How to delete your Origin Sports account, what goes and what stays with the club.";

// Open to anyone: the app stores ask for a page that says how, readable without signing in.
export const Route = createFileRoute("/delete-account")({
  head: () => ({
    meta: [
      { title: "Delete your account | Origin Sports" },
      { name: "description", content: DESCRIPTION },
    ],
  }),
  component: () => (
    <Page><DeleteAccount /></Page>
  ),
});
