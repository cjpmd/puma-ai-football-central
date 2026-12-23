import { readableOn, type ShirtPattern } from "./shirt";

/** The colours a kit part can take: the same set the website offers. These are kit colours, not the app's own. */
export const KIT_COLOURS = [
  { hex: "#000000", name: "Black" },
  { hex: "#ffffff", name: "White" },
  { hex: "#dc2626", name: "Red" },
  { hex: "#ef4444", name: "Light red" },
  { hex: "#f97316", name: "Orange" },
  { hex: "#f59e0b", name: "Amber" },
  { hex: "#facc15", name: "Yellow" },
  { hex: "#84cc16", name: "Lime" },
  { hex: "#10b981", name: "Green" },
  { hex: "#06b6d4", name: "Cyan" },
  { hex: "#0ea5e9", name: "Sky blue" },
  { hex: "#3b82f6", name: "Blue" },
  { hex: "#6366f1", name: "Indigo" },
  { hex: "#8b5cf6", name: "Violet" },
  { hex: "#a855f7", name: "Purple" },
  { hex: "#ec4899", name: "Pink" },
  { hex: "#e11d48", name: "Crimson" },
  { hex: "#1e40af", name: "Royal blue" },
  { hex: "#1e3a8a", name: "Navy" },
  { hex: "#0c4a6e", name: "Dark teal" },
] as const;

export const KIT_PARTS = [
  { key: "shirtColor", label: "Shirt" },
  { key: "sleeveColor", label: "Sleeves" },
  { key: "stripeColor", label: "Pattern" },
  { key: "collarColor", label: "Trim" },
  { key: "numberColor", label: "Number" },
  { key: "shortsColor", label: "Shorts" },
  { key: "socksColor", label: "Socks" },
] as const;
export type KitPart = (typeof KIT_PARTS)[number]["key"];

export const KIT_PATTERN_CHOICES = [
  { value: "solid", label: "Plain" },
  { value: "stripes", label: "Stripes" },
  { value: "hoops", label: "Hoops" },
  { value: "halves", label: "Halves" },
  { value: "sash", label: "Sash" },
  { value: "pinstripes", label: "Pinstripe" },
  { value: "band", label: "Band" },
  { value: "chevron", label: "Chevron" },
  { value: "shoulders", label: "Shoulder" },
  { value: "fade", label: "Fade" },
] as const satisfies readonly { value: ShirtPattern; label: string }[];

export const KIT_COLLAR_CHOICES = [
  { value: "crew", label: "Crew neck" },
  { value: "v", label: "V-neck" },
] as const;

/**
 * A new colour for one part. Sleeves that matched the shirt go on matching it, and a number left at whichever of black
 * and white reads best stays readable, until each is given a colour of its own.
 */
export function recolour(design: Record<KitPart, string>, part: KitPart, hex: string): Partial<Record<KitPart, string>> {
  if (part !== "shirtColor") return { [part]: hex };
  return {
    shirtColor: hex,
    ...(design.sleeveColor === design.shirtColor ? { sleeveColor: hex } : {}),
    ...(design.numberColor === readableOn(design.shirtColor) ? { numberColor: readableOn(hex) } : {}),
  };
}

/** The name of a kit colour, for screen readers; a colour set on the website outside this set reads as its code. */
export function kitColourName(hex: string): string {
  return KIT_COLOURS.find((colour) => colour.hex === hex.toLowerCase())?.name ?? hex;
}

/** Splits what someone typed for sizes ("S, M, L" or one per line) into a tidy list without repeats. */
export function sizesFromText(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,\n]/)
    .map((size) => size.trim())
    .filter((size) => size.length > 0 && size.length <= 20 && !seen.has(size.toLowerCase()) && seen.add(size.toLowerCase()) !== undefined);
}

interface Sized {
  squadNumber: number;
  name: string;
  kitSizes: readonly { item: string; size: string }[];
}
const takes = (player: Sized, item: string) => player.kitSizes.find((entry) => entry.item === item)?.size ?? null;
// A spreadsheet runs a cell that starts like a sum, so such a name is written as plain words.
const cell = (text: string) => {
  const safe = /^[=+\-@\t]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** The squad's sizes as comma-separated lines, the way a spreadsheet opens them. */
export function sizesTable(players: readonly Sized[], items: readonly string[]): string {
  return [["Number", "Player", ...items], ...players.map((player) => [String(player.squadNumber), player.name, ...items.map((item) => takes(player, item) ?? "")])].map((row) => row.map(cell).join(",")).join("\n");
}

/** How many of each size an order needs, item by item, and how many players have no size yet. */
export function sizeTotals(players: readonly Sized[], items: readonly string[]): { item: string; sizes: { size: string; count: number }[]; unset: number }[] {
  return items.map((item) => {
    const counts = new Map<string, number>();
    let unset = 0;
    for (const player of players) {
      const size = takes(player, item);
      if (size) counts.set(size, (counts.get(size) ?? 0) + 1);
      else unset++;
    }
    return { item, sizes: [...counts].map(([size, count]) => ({ size, count })).sort((a, b) => b.count - a.count), unset };
  });
}
