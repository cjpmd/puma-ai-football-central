import type { GetMatchOutput } from "./api.gen";

export type Match = GetMatchOutput;
export type MatchTeam = Match["teams"][number];
export type MatchPeriod = MatchTeam["periods"][number];
export type MatchPlayer = MatchPeriod["starters"][number];
export type MatchEvent = Match["events"][number];

/** Seconds on the shared match clock at `nowMs`, a time on the server's clock. */
export function clockSeconds(timer: Match["timer"], nowMs: number): number {
  const banked = Math.max(0, timer.pausedElapsedSeconds);
  if (!timer.running || !timer.startedAt) return banked;
  const started = new Date(timer.startedAt).getTime();
  return Number.isNaN(started) ? banked : banked + Math.max(0, Math.floor((nowMs - started) / 1000));
}

export function clockText(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Who is on the pitch and who is on the bench in a period, once the substitutions recorded in it are applied in order. */
export function sidesAfterSubstitutions(period: MatchPeriod, events: MatchEvent[]): { pitch: MatchPlayer[]; bench: MatchPlayer[] } {
  const pitch = [...period.starters];
  const bench = [...period.substitutes];
  for (const event of events) {
    if (event.type !== "substitution" || event.period !== period.number || !event.playerOnId) continue;
    const off = pitch.findIndex((player) => player.id === event.playerId);
    const on = bench.findIndex((player) => player.id === event.playerOnId);
    if (off < 0 || on < 0) continue;
    const leaving = pitch[off];
    const arriving = bench[on];
    if (!leaving || !arriving) continue;
    pitch[off] = { ...arriving, position: leaving.position };
    bench[on] = { ...leaving, position: "" };
  }
  return { pitch, bench };
}

const WORDS: Record<string, string> = {
  goal: "Goal",
  assist: "Assist",
  save: "Save",
  yellow_card: "Yellow card",
  red_card: "Red card",
  substitution: "Substitution",
};

/** A recorded event in words; a kind added later reads as its own name. */
export function eventWord(type: string): string {
  return WORDS[type] ?? type.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase());
}
