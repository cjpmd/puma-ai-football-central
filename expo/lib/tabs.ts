import { palette } from "./theme";

// The app's places, in the order the bar shows them: Home in the middle, two either side.
// The second holds matches, friendlies, training and socials, so it isn't called Fixtures; its address keeps the old name.
export const tabs = [
  { name: "fixtures", title: "Schedule", sf: { default: "calendar", selected: "calendar" }, md: "calendar_today", web: "calendar_today" },
  { name: "squad", title: "Squad", sf: { default: "person.3", selected: "person.3.fill" }, md: "groups", web: "groups" },
  { name: "index", title: "Home", sf: { default: "house", selected: "house.fill" }, md: "home", web: "home" },
  { name: "training", title: "Training", sf: { default: "figure.run", selected: "figure.run" }, md: "directions_run", web: "directions_run" },
  { name: "profile", title: "Me", sf: { default: "person.circle", selected: "person.circle.fill" }, md: "account_circle", web: "account_circle" },
] as const;

export const accent = palette.dark.primary;
