import { useAcademyTeams } from '@/hooks/useAcademyTeams';

/** Says that a team is an academy's, beside its name wherever teams are listed. */
export function AcademyMark({ teamId }: { teamId: string }) {
  if (!useAcademyTeams().has(teamId)) return null;
  return <span className="inline-block shrink-0 rounded-md bg-primary/15 px-2 py-0.5 text-xs font-medium text-foreground">Academy</span>;
}

export type TeamKind = 'all' | 'academy' | 'club';
export const ofKind = (kind: TeamKind, academy: Map<string, string>) => (team: { id: string }): boolean => kind === 'all' || academy.has(team.id) === (kind === 'academy');

/** All teams, only the academy's, or only the others. Nothing to choose when every team is one kind. */
export function TeamKindFilter({ teams, value, onChange }: { teams: readonly { id: string }[]; value: TeamKind; onChange: (kind: TeamKind) => void }) {
  const academy = useAcademyTeams();
  const inside = teams.filter((team) => academy.has(team.id)).length;
  if (inside === 0 || inside === teams.length) return null;
  const options: [TeamKind, string][] = [['all', `All ${teams.length}`], ['academy', `Academy ${inside}`], ['club', `Other teams ${teams.length - inside}`]];
  return (
    <div role="group" aria-label="Which teams" className="flex flex-wrap gap-2">
      {options.map(([kind, label]) => (
        <button key={kind} type="button" aria-pressed={value === kind} onClick={() => onChange(kind)} className={`min-h-11 rounded-lg px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${value === kind ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground'}`}>{label}</button>
      ))}
    </div>
  );
}
