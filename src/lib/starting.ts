/** The ways to get started once signed in, as `/welcome?start=` and the front page's buttons name them. */
export const WAYS = ["join", "team", "club"] as const;
export type Way = (typeof WAYS)[number];

/** One of the ways, or null for anything else: it comes from a web address or from what the person signed up with. */
export const wayFrom = (value: unknown): Way | null => WAYS.find((way) => way === value) ?? null;

/** What follows making an account, said above the form. */
export const NEXT: Record<Way, string> = {
  join: "Then join your team with a code.",
  team: "Then start your team.",
  club: "Then start your club.",
};
