// Social and fundraising events: what is asked for and how it reads. The same file is in `src/lib` and `expo/lib`: change both.
// Origin shows a link to pay or donate and never handles the money.

export const GATHERINGS = ["social", "fundraising"] as const;
export type GatheringType = (typeof GATHERINGS)[number];
export const isGathering = (type: string): type is GatheringType => (GATHERINGS as readonly string[]).includes(type);

export interface Gathering {
  /** In the organiser's words: "£5 a child, adults free". */
  cost: string | null;
  link: string | null;
  raisingFor: string | null;
  target: number | null;
  raised: number | null;
}

/** The same, as it is typed. */
export type GatheringForm = Record<keyof Gathering, string>;
export const EMPTY_FORM: GatheringForm = { cost: "", link: "", raisingFor: "", target: "", raised: "" };
export const formOf = (saved: Gathering | null | undefined): GatheringForm => ({
  cost: saved?.cost ?? "",
  link: saved?.link ?? "",
  raisingFor: saved?.raisingFor ?? "",
  target: saved?.target?.toString() ?? "",
  raised: saved?.raised?.toString() ?? "",
});

/** "£1,250", or "£12.50" when there are pence. */
export const money = (amount: number) => {
  const [pounds = "0", pence] = (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).split(".");
  return `£${pounds.replace(/\B(?=(\d{3})+$)/g, ",")}${pence ? `.${pence}` : ""}`;
};

/** Reads "£1,250.50"; null when empty, undefined when it isn't an amount. */
function amountIn(typed: string): number | null | undefined {
  const text = typed.replace(/[£,\s]/g, "");
  if (!text) return null;
  return /^\d{1,7}(\.\d{1,2})?$/.test(text) ? Number(text) : undefined;
}

/** A full secure address from what someone types or pastes; null when empty, undefined when it isn't a web address. */
function linkIn(typed: string): string | null | undefined {
  const text = typed.trim();
  if (!text) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text.replace(/^http:/i, "https:").replace(/^https:/i, "https:") : `https://${text}`;
  return /^https:\/\/[^\s/?#@:]+\.[^\s/?#@:]{2,}([/?#:]\S*)?$/.test(full) && full.length <= 500 ? full : undefined;
}

/** What to save from the form, or what to put right first. Only a fundraiser keeps what it is for and its amounts. */
export function readGathering(type: GatheringType, form: GatheringForm): { gathering: Gathering } | { problem: string } {
  const link = linkIn(form.link);
  if (link === undefined) return { problem: "That link doesn't look like a web address. Copy it from the payment page." };
  const words = { cost: form.cost.trim() || null, link };
  if (type === "social") return { gathering: { ...words, raisingFor: null, target: null, raised: null } };
  const target = amountIn(form.target), raised = amountIn(form.raised);
  if (target === undefined || target === 0) return { problem: "Enter the target as an amount, such as 500." };
  if (raised === undefined) return { problem: "Enter what was raised as an amount, such as 320.50." };
  return { gathering: { ...words, raisingFor: form.raisingFor.trim() || null, target, raised } };
}

/** "£320 raised of £500", "Target £500", or nothing to say yet. */
export function raisedWords({ target, raised }: Pick<Gathering, "target" | "raised">): string | null {
  if (raised !== null) return target !== null ? `${money(raised)} raised of ${money(target)}` : `${money(raised)} raised`;
  return target !== null ? `Target ${money(target)}` : null;
}

export const linkLabel = (type: string) => (type === "fundraising" ? "Donate" : "Pay online");
/** "Opens gofundme.com", so families know whose page they are going to. */
export const linkSite = (link: string) => `Opens ${link.replace(/^https:\/\/(www\.)?/i, "").replace(/[/?#:].*$/, "").toLowerCase()}`;
/** What the form says about the link and the cost, which are both optional. */
export const askedOf = (type: GatheringType) =>
  type === "fundraising"
    ? { cost: "£2 a go, bring cash", link: "Online donation page (optional)", help: "Paste the link to your own page, such as GoFundMe or JustGiving. Collecting on the day? Leave it empty and no Donate button shows." }
    : { cost: "£5 a child, adults free", link: "Online payment page (optional)", help: "Paste the link to your own payment page. Paying on the day? Leave it empty and no Pay button shows." };

/** The event's columns in the database. */
export interface GatheringRow {
  cost?: string | null;
  pay_link?: string | null;
  raising_for?: string | null;
  raise_target?: number | null;
  raise_total?: number | null;
}
export const fromRow = (row: GatheringRow): Gathering => ({
  cost: row.cost ?? null,
  link: row.pay_link ?? null,
  raisingFor: row.raising_for ?? null,
  target: row.raise_target ?? null,
  raised: row.raise_total ?? null,
});
/** Any other kind of event is saved without these. */
export const toRow = (gathering: Gathering | null | undefined): Required<GatheringRow> => ({
  cost: gathering?.cost ?? null,
  pay_link: gathering?.link ?? null,
  raising_for: gathering?.raisingFor ?? null,
  raise_target: gathering?.target ?? null,
  raise_total: gathering?.raised ?? null,
});
