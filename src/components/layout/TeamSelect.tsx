import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { Team } from '@/types';

/** Which team, on a page that shows one at a time. Nothing for someone with a single team. */
export function TeamSelect({ team, teams, onChoose }: { team: Team | null; teams: Team[]; onChoose: (id: string) => void }) {
  if (teams.length < 2) return null;
  return (
    <Select value={team?.id ?? ''} onValueChange={onChoose}>
      <SelectTrigger className="w-60" aria-label="Team"><SelectValue placeholder="Choose a team" /></SelectTrigger>
      <SelectContent>{teams.map((entry) => <SelectItem key={entry.id} value={entry.id}>{entry.name}</SelectItem>)}</SelectContent>
    </Select>
  );
}
