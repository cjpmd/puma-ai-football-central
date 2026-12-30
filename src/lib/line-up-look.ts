import { lineupKits } from '@/lib/phone-rules';

/** What a team wears on the drawn pitch, and the name on the boards behind the goal. */
export interface LineupLook extends ReturnType<typeof lineupKits> {
  teamName: string;
  gameFormat: string;
}

export const lookFor = (team: { name: string; kit_designs: unknown } | null, gameFormat: string, kit: string | null): LineupLook => ({
  teamName: team?.name ?? '',
  gameFormat,
  ...lineupKits(team?.kit_designs, kit),
});
