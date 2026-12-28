import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { InvitePerson } from '@/components/invitations/InvitePerson';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useTeamContext } from '@/contexts/TeamContext';
import { AGE_GROUPS, eventName, GAME_FORMATS, teamRoleLabel, TEAM_ROLES } from '@/lib/academy/squads';
import { dayText } from '@/lib/academy/rules';
import { Link, useNavigate } from '@/lib/router-compat';
import { loadStaff } from '@/services/academyGrowingService';
import { loadSettings, setSquad, type Academy } from '@/services/academyService';
import { changeTeam, createTeam, loadTeams, removeTeamStaff, setTeamStaff, type TeamRow } from '@/services/academySquadsService';

const options = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

function AddSheet({ academy, taken, onClose, onAdded }: { academy: Academy; taken: string[]; onClose: () => void; onAdded: () => Promise<void> }) {
  const { save, saving } = useSave();
  const [making, setMaking] = useState(true);
  const [name, setName] = useState('');
  const [named, setNamed] = useState(false);
  const [age, setAge] = useState('');
  const [format, setFormat] = useState('');
  const [existing, setExisting] = useState('');
  const club = useQuery({ queryKey: ['academy', academy.id, 'settings'], queryFn: () => loadSettings(academy) });
  const others = (club.data?.teams ?? []).filter((team) => !taken.includes(team.id));
  const finish = async (ok: boolean) => {
    if (!ok) return;
    await onAdded();
    onClose();
  };
  return (
    <Sheet title="Add a team" detail="It joins the club and the academy straight away." onClose={onClose}>
      <div role="group" aria-label="What to add" className="grid grid-cols-2 gap-2">
        <Button variant={making ? 'default' : 'outline'} aria-pressed={making} className="min-h-11" onClick={() => setMaking(true)}>A new team</Button>
        <Button variant={making ? 'outline' : 'default'} aria-pressed={!making} className="min-h-11" onClick={() => setMaking(false)}>One the club has</Button>
      </div>
      {making ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field id="t-age" label="Age group"><Choice id="t-age" value={age} placeholder="Choose" options={options(AGE_GROUPS)} onChange={(value) => { setAge(value); if (!named) setName(value ? `${value}s` : ''); }} /></Field>
            <Field id="t-format" label="Players a side"><Choice id="t-format" value={format} placeholder="Choose" options={options(GAME_FORMATS)} onChange={setFormat} /></Field>
          </div>
          <Field id="t-name" label="Name"><Input id="t-name" className="h-11 text-base" maxLength={100} value={name} onChange={(event) => { setNamed(true); setName(event.target.value); }} /></Field>
          <Button className="min-h-11 w-full" disabled={saving || !name.trim() || !age || !format} onClick={() => void save(() => createTeam(academy.id, name, age, format), `${name.trim()} added`).then(finish)}>{saving ? 'Adding…' : 'Add the team'}</Button>
        </>
      ) : (
        <Loaded read={club}>
          {() => others.length === 0 ? <p className="text-sm text-muted-foreground">Every team at the club is already in the academy.</p> : (
            <>
              <Field id="t-existing" label="Team" hint="Everyone in it stays. Its coaches start to see its players here, and the academy's leaders can run it."><Choice id="t-existing" value={existing} placeholder="Choose" options={others.map((team) => ({ value: team.id, label: `${team.name}, ${team.age_group}` }))} onChange={setExisting} /></Field>
              <Button className="min-h-11 w-full" disabled={saving || !existing} onClick={() => void save(() => setSquad(academy.id, existing, true), 'Team added').then(finish)}>{saving ? 'Adding…' : 'Add to the academy'}</Button>
            </>
          )}
        </Loaded>
      )}
    </Sheet>
  );
}

function ChangeSheet({ academy, team, head, onClose, onChanged }: { academy: Academy; team: TeamRow; head: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const { save, saving } = useSave();
  const [name, setName] = useState(team.name);
  const [age, setAge] = useState(team.ageGroup);
  const [format, setFormat] = useState(team.gameFormat);
  const [sure, setSure] = useState(false);
  const ages = options(AGE_GROUPS.includes(team.ageGroup) ? AGE_GROUPS : [team.ageGroup, ...AGE_GROUPS]);
  const formats = options((GAME_FORMATS as readonly string[]).includes(team.gameFormat) ? GAME_FORMATS : [team.gameFormat, ...GAME_FORMATS]);
  const finish = async (ok: boolean) => {
    if (!ok) return;
    await onChanged();
    onClose();
  };
  return (
    <Sheet title={team.name} onClose={onClose}>
      <Field id="c-name" label="Name"><Input id="c-name" className="h-11 text-base" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="c-age" label="Age group"><Choice id="c-age" value={age} options={ages} onChange={setAge} /></Field>
        <Field id="c-format" label="Players a side"><Choice id="c-format" value={format} options={formats} onChange={setFormat} /></Field>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !name.trim()} onClick={() => void save(() => changeTeam(team.id, { name: name.trim(), age_group: age, game_format: format }), 'Saved').then(finish)}>Save</Button>
      {head ? (
        <div className="border-t border-border pt-4">
          <p className="mb-3 text-sm text-muted-foreground">Taking a team out keeps it, with everyone in it, as an ordinary club team. Its players stop being in the academy.</p>
          <Button variant={sure ? 'destructive' : 'outline'} className="min-h-11 w-full" disabled={saving} onClick={() => (sure ? void save(() => setSquad(academy.id, team.id, false), `${team.name} is no longer in the academy`).then(finish) : setSure(true))}>{sure ? `Yes, take ${team.name} out` : 'Take out of the academy'}</Button>
        </div>
      ) : null}
    </Sheet>
  );
}

function CoachesSheet({ academyId, team, onClose }: { academyId: string; team: TeamRow; onClose: () => void }) {
  const { save, saving } = useSave();
  const { user } = useAuth();
  const [who, setWho] = useState('');
  const [role, setRole] = useState<string>('team_coach');
  const [removing, setRemoving] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const staff = useQuery({ queryKey: ['academy', academyId, 'staff'], queryFn: () => loadStaff(academyId) });
  const here = new Set(team.staff.map((person) => person.userId));
  const choices = (staff.data ?? []).filter((person) => !here.has(person.user_id) && person.user_id !== user?.id);
  if (inviting) return <InvitePerson to={team.name} teamId={team.id} roles={TEAM_ROLES} onClose={onClose} />;
  return (
    <Sheet title={`${team.name} coaches`} detail="They run this team: its fixtures, its line-ups and its players. The academy's leaders can do the same for every team without being listed here." onClose={onClose}>
      {team.staff.length === 0 ? <p className="text-sm">Nobody yet.</p> : (
        <ul className="divide-y divide-border">
          {team.staff.map((person) => (
            <li key={person.userId} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 basis-32 font-medium">{person.name}</span>
              {person.userId === user?.id ? <Tag>{teamRoleLabel[person.role]}, you</Tag> : (
                <>
                  <span className="w-44"><label className="sr-only" htmlFor={`r-${person.userId}`}>{person.name}'s role</label><Choice id={`r-${person.userId}`} value={person.role} options={TEAM_ROLES.map((value) => ({ value, label: teamRoleLabel[value]! }))} onChange={(value) => void save(() => setTeamStaff(team.id, person.userId, value), 'Role changed')} /></span>
                  <Button variant={removing === person.userId ? 'destructive' : 'outline'} size="sm" className="min-h-11" disabled={saving} aria-label={`${removing === person.userId ? 'Yes, remove' : 'Remove'} ${person.name}`} onClick={() => (removing === person.userId ? void save(() => removeTeamStaff(team.id, person.userId), `${person.name} removed`).then(() => setRemoving(null)) : setRemoving(person.userId))}>{removing === person.userId ? 'Yes, remove' : 'Remove'}</Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-3 border-t border-border pt-4">
        {choices.length > 0 ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id="k-who" label="Add someone from the academy"><Choice id="k-who" value={who} placeholder="Choose" options={choices.map((person) => ({ value: person.user_id, label: person.person_name }))} onChange={setWho} /></Field>
              <Field id="k-role" label="As"><Choice id="k-role" value={role} options={TEAM_ROLES.map((value) => ({ value, label: teamRoleLabel[value]! }))} onChange={setRole} /></Field>
            </div>
            <Button className="min-h-11 w-full" disabled={saving || !who} onClick={() => void save(() => setTeamStaff(team.id, who, role), 'Added').then((ok) => { if (ok) setWho(''); })}>Add</Button>
          </>
        ) : null}
        <Button variant="outline" className="min-h-11 w-full" onClick={() => setInviting(true)}>Invite someone by email</Button>
      </div>
    </Sheet>
  );
}

function TeamsBody({ academy, access }: AcademyContext) {
  const { teams: mine, refreshUserData } = useAuth();
  const { setCurrentTeam } = useTeamContext();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<{ team: string; what: 'change' | 'coaches' } | null>(null);
  const read = useQuery({ queryKey: ['academy', academy.id, 'teams'], queryFn: () => loadTeams(academy.id) });
  const visit = (teamId: string, path: string) => {
    const team = mine?.find((entry) => entry.id === teamId);
    if (team) setCurrentTeam(team);
    navigate(path);
  };
  return (
    <Loaded read={read}>
      {(teams) => {
        const chosen = teams.find((team) => team.id === open?.team);
        return (
          <>
            <PageTitle title="Teams" detail={teams.length ? `${teams.length} ${teams.length === 1 ? 'team' : 'teams'}, ${teams.reduce((sum, team) => sum + team.players, 0)} players` : undefined} action={access.head ? <Button className="min-h-11" onClick={() => setAdding(true)}>Add a team</Button> : null} />
            {teams.length === 0 ? <Panel><Empty>{access.head ? 'No teams yet. Add one for each age group.' : 'You have no teams here yet.'}</Empty></Panel> : (
              <ul className="grid gap-4 md:grid-cols-2">
                {teams.map((team) => (
                  <li key={team.id} className="flex flex-col gap-3 rounded-xl bg-card p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><h2 className="truncate text-lg font-semibold">{team.name}</h2><p className="text-sm text-muted-foreground">{team.ageGroup}, {team.gameFormat}</p></div>
                      <p className="shrink-0 text-right"><span className="block text-2xl font-bold tabular-nums leading-none">{team.players}</span><span className="text-xs text-muted-foreground">{team.players === 1 ? 'player' : 'players'}</span></p>
                    </div>
                    <dl className="space-y-1 text-sm">
                      <div className="flex gap-2"><dt className="w-20 shrink-0 text-muted-foreground">Coaches</dt><dd className={team.staff.length ? 'min-w-0' : 'font-medium text-amber-300'}>{team.staff.length ? team.staff.map((person) => person.name).join(', ') : 'Nobody yet'}</dd></div>
                      <div className="flex gap-2"><dt className="w-20 shrink-0 text-muted-foreground">Next</dt><dd className="min-w-0">{team.next ? `${eventName(team.next)}, ${dayText(team.next.date)}${team.next.startTime ? ` at ${team.next.startTime}` : ''}` : 'No match in the calendar'}</dd></div>
                      {team.joinCode ? <div className="flex gap-2"><dt className="w-20 shrink-0 text-muted-foreground">Join code</dt><dd className="select-all font-mono">{team.joinCode}</dd></div> : null}
                    </dl>
                    {team.runs ? (
                      <div className="mt-auto flex flex-wrap gap-2 pt-1">
                        <Button variant="outline" size="sm" className="min-h-11" aria-label={`${team.name} squad`} onClick={() => visit(team.id, '/players')}>Squad</Button>
                        <Button variant="outline" size="sm" className="min-h-11" asChild><Link to={`${areaPath(academy.id, 'fixtures')}?squad=${team.id}`} aria-label={`${team.name} fixtures`}>Fixtures</Link></Button>
                        {team.manages ? <Button variant="outline" size="sm" className="min-h-11" aria-label={`${team.name} coaches`} onClick={() => setOpen({ team: team.id, what: 'coaches' })}>Coaches</Button> : null}
                        <Button variant="outline" size="sm" className="min-h-11" aria-label={`Change ${team.name}`} onClick={() => setOpen({ team: team.id, what: 'change' })}>Change</Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {adding ? <AddSheet academy={academy} taken={teams.map((team) => team.id)} onClose={() => setAdding(false)} onAdded={refreshUserData} /> : null}
            {chosen && open?.what === 'change' ? <ChangeSheet key={chosen.id} academy={academy} team={chosen} head={access.head} onClose={() => setOpen(null)} onChanged={refreshUserData} /> : null}
            {chosen && open?.what === 'coaches' ? <CoachesSheet key={chosen.id} academyId={academy.id} team={chosen} onClose={() => setOpen(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Teams() {
  return <AcademyShell area="teams">{(context) => <TeamsBody {...context} />}</AcademyShell>;
}
