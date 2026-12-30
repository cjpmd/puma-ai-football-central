import { Check, ChevronsUpDown, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuth } from '@/contexts/AuthContext';
import { useClubContext } from '@/contexts/ClubContext';
import { useTeamContext } from '@/contexts/TeamContext';
import type { Team } from '@/types';

/** A crest, or the first letters of a name where there is none. */
export function Crest({ name, src, size = 36, children }: { name: string; src?: string | null | undefined; size?: number; children?: ReactNode }) {
  const box = { width: size, height: size };
  if (src) return <img src={src} alt="" style={box} className="shrink-0 rounded-full bg-secondary object-cover" />;
  return (
    <span aria-hidden style={{ ...box, fontSize: size * 0.42 }} className="grid shrink-0 place-items-center rounded-full bg-accent font-display font-bold text-foreground">
      {children ?? name.split(/\s+/).map((word) => word[0]).join('').toUpperCase().slice(0, 2)}
    </span>
  );
}

/** Which team the pages are about. Chosen once here, and Schedule, Squad, Training and Staff all follow it. */
export function TeamPicker() {
  const { teams: worked, allTeams } = useAuth();
  const { currentClub, availableClubs, setCurrentClub } = useClubContext();
  const { currentTeam, setCurrentTeam, viewMode, setViewMode } = useTeamContext();
  const [open, setOpen] = useState(false);
  const teams = worked.length ? worked : allTeams;
  const every = viewMode === 'all' && teams.length > 1;
  // A club chosen here narrows the teams under it, so its name is said beside "All teams".
  const club = availableClubs.length > 0 ? currentClub : null;
  const team = every ? null : (currentTeam ?? teams[0] ?? null);
  if (teams.length === 0 && !club) return null;

  const name = team?.name ?? (teams.length ? 'All teams' : (club?.name ?? ''));
  const under = team ? [team.ageGroup, club?.id === team.clubId ? club?.name : null].filter(Boolean).join(' · ') : teams.length ? (club?.name ?? `${teams.length} teams`) : null;
  const face = team ? <Crest name={team.name} src={team.logoUrl} /> : <Crest name={name} src={club?.logoUrl}>{club ? undefined : <Users className="h-4 w-4" />}</Crest>;
  const words = (
    <span className="min-w-0 flex-1 text-left">
      <span className="block truncate text-[15px] font-semibold leading-5 text-foreground">{name}</span>
      {under ? <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{under}</span> : null}
    </span>
  );
  if (teams.length < 2 && availableClubs.length < 2) return <div className="flex items-center gap-3 rounded-lg bg-card p-2.5">{face}{words}</div>;

  const choose = (next: Team | null) => {
    if (!next) setViewMode('all');
    else {
      const its = availableClubs.find((entry) => entry.id === next.clubId);
      if (its && its.id !== currentClub?.id) setCurrentClub(its);
      setCurrentTeam(next);
    }
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger aria-label={`Team: ${name}. Change`} className="flex w-full items-center gap-3 rounded-lg bg-card p-2.5 transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
        {face}
        {words}
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="start">
        <Command>
          {teams.length > 6 ? <CommandInput placeholder="Find a team" /> : null}
          <CommandList>
            <CommandEmpty>No team has that name.</CommandEmpty>
            {availableClubs.length > 1 ? (
              <CommandGroup heading="Club">
                {availableClubs.map((entry) => (
                  <CommandItem key={entry.id} value={`club ${entry.name} ${entry.id}`} onSelect={() => { setCurrentClub(entry); setViewMode('all'); setOpen(false); }}>
                    <span className="flex min-w-0 flex-1 items-center gap-3"><Crest name={entry.name} src={entry.logoUrl} size={28} /><span className="truncate">{entry.name}</span></span>
                    {entry.id === currentClub?.id ? <Check className="h-4 w-4 text-primary" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {teams.length ? (
              <CommandGroup heading="Team">
                {teams.length > 1 ? (
                  <CommandItem value="all teams" onSelect={() => choose(null)}>
                    <span className="flex flex-1 items-center gap-3"><Crest name="All" size={28}><Users className="h-3.5 w-3.5" /></Crest>All teams</span>
                    {every ? <Check className="h-4 w-4 text-primary" /> : null}
                  </CommandItem>
                ) : null}
                {teams.map((entry) => (
                  <CommandItem key={entry.id} value={`${entry.name} ${entry.id}`} onSelect={() => choose(entry)}>
                    <span className="flex min-w-0 flex-1 items-center gap-3"><Crest name={entry.name} src={entry.logoUrl} size={28} /><span className="truncate">{entry.name}</span></span>
                    {entry.id === team?.id ? <Check className="h-4 w-4 text-primary" /> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
