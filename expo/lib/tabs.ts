import { palette } from "./theme";

// The app's places, read by both tab layouts so the phones and Quick view cannot drift.
export const tabs = [
  { name: "index", title: "Fixtures", sf: { default: "calendar", selected: "calendar" }, md: "calendar_today", web: "calendar_today" },
  { name: "squad", title: "Squad", sf: { default: "person.3", selected: "person.3.fill" }, md: "groups", web: "groups" },
  { name: "profile", title: "Me", sf: { default: "person.circle", selected: "person.circle.fill" }, md: "account_circle", web: "account_circle" },
] as const;

export const accent = palette.dark.primary;
export const accentTint = "#3a2a5c";
