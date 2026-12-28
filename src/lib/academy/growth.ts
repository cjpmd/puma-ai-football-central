/**
 * Growth, following the Scottish FA's bio-banding guide for clubs: under 85% of predicted adult height is before the growth
 * spurt, 85% to 96% is in it, and 96% and over is after it. The predicted height comes from the academy's own Khamis-Roche
 * screening; nothing here predicts it, and nothing here decides who is picked.
 */

export type GrowthBand = 'before' | 'during' | 'after';
export const bandLabel: Record<GrowthBand, string> = { before: 'Before growth spurt', during: 'In growth spurt', after: 'After growth spurt' };

export interface Measurement {
  measured_on: string;
  height_cm: number;
  predicted_adult_cm: number | null;
  joint_pain: boolean | null;
}

export interface GrowthSummary {
  measuredOn: string;
  heightCm: number;
  /** Share of predicted adult height, or null until a prediction has been entered. */
  percent: number | null;
  band: GrowthBand | null;
  cmPerYear: number | null;
  jointPain: boolean | null;
  /** How many of the guide's three signs show. Pain counts only for those allowed to see it. */
  signs: number;
}

/** Fast growth, cm a year. 7.2 is the point used in the academy studies reviewed by Hall and Erskine (Sports Medicine, 2025). */
export const FAST_GROWTH = 7.2;

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export function bandOf(percent: number): GrowthBand {
  if (percent < 85) return 'before';
  return percent < 96 ? 'during' : 'after';
}

/** Growth a year. Readings under ten weeks apart are left out: a few millimetres of measuring error would swamp them. */
export function growthPerYear(rows: Measurement[]): number | null {
  const sorted = [...rows].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const latest = sorted.at(-1);
  if (!latest) return null;
  const earlier = sorted.filter((row) => {
    const days = daysBetween(row.measured_on, latest.measured_on);
    return days >= 70 && days <= 400;
  });
  const from = earlier.at(-1);
  if (!from) return null;
  const rate = ((latest.height_cm - from.height_cm) / daysBetween(from.measured_on, latest.measured_on)) * 365.25;
  return Math.round(rate * 10) / 10;
}

export function summarise(rows: Measurement[]): GrowthSummary | null {
  const sorted = [...rows].sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  const latest = sorted.at(-1);
  if (!latest) return null;
  const predicted = latest.predicted_adult_cm ?? [...sorted].reverse().find((row) => row.predicted_adult_cm !== null)?.predicted_adult_cm ?? null;
  const percent = predicted ? Math.round((latest.height_cm / predicted) * 1000) / 10 : null;
  const cmPerYear = growthPerYear(sorted);
  const signs = [percent !== null && percent >= 86 && percent <= 94, cmPerYear !== null && cmPerYear >= FAST_GROWTH, latest.joint_pain === true].filter(Boolean).length;
  return { measuredOn: latest.measured_on, heightCm: latest.height_cm, percent, band: percent === null ? null : bandOf(percent), cmPerYear, jointPain: latest.joint_pain, signs };
}

/** The first day of the quarter a day falls in: measurements are due once a quarter. */
export function quarterStart(day: string): string {
  const month = Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1;
  return `${day.slice(0, 4)}-${String(month).padStart(2, '0')}-01`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Whether players may play down, and who says so, for one rulebook on one day. */
export function playDownText(book: { nation: string; play_down_by: string | null; play_down_opens: number[] | null }, day: string): string {
  if (!book.play_down_by) return `We haven't found a rule for ${book.nation} on playing down, so approvals can't be recorded here. Ask the league before a player plays below their age group.`;
  const month = Number(day.slice(5, 7));
  const opens = [...(book.play_down_opens ?? [])].sort((a, b) => a - b);
  const next = opens.find((start) => start >= month) ?? opens[0];
  const window = !next ? '' : next === month ? `The ${MONTHS[next - 1]} window is open. ` : `The next window is ${MONTHS[next - 1]}. `;
  return `${window}${book.play_down_by} approves each player for three months. Without an approval they can't play down.`;
}
