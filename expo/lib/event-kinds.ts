/** The colour an event is marked with. Its kind is always said in words too. The website's are the --kind colours in src/styles.css: change both. */
export type EventKind = "match" | "friendly" | "cup" | "training" | "social" | "trip" | "other";

export const kindColour: Record<EventKind, string> = {
  match: "#bc96f2",
  friendly: "#52d1e0",
  cup: "#f9e058",
  training: "#669dff",
  social: "#ff99ce",
  trip: "#ff9d47",
  other: "#b9a9d4",
};
export const kindWords: Record<EventKind, string> = {
  match: "Match",
  friendly: "Friendly",
  cup: "Tournament or festival",
  training: "Training",
  social: "Social or fundraising",
  trip: "Trip",
  other: "Other",
};

const kinds: Record<string, EventKind> = {
  match: "match",
  fixture: "match",
  friendly: "friendly",
  tournament: "cup",
  festival: "cup",
  training: "training",
  social: "social",
  fundraising: "social",
  travel: "trip",
  trip: "trip",
};
/** From the event's type, or the word for it that comes with every event. */
export const kindOfEvent = (type: string): EventKind => kinds[type.toLowerCase()] ?? "other";
export const colourOf = (type: string) => kindColour[kindOfEvent(type)];
