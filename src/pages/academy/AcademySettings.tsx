import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { dayText, levelLabel, localDay, roleLabel, ROLES_TO_GIVE, type Level } from '@/lib/academy/rules';
import { addPerson, changeAcademy, loadSettings, removePerson, setSquad } from '@/services/academyService';

function SettingsBody({ academy }: AcademyContext) {
  const { save, saving } = useSave();
  const [name, setName] = useState(academy.name);
  const [signedBy, setSignedBy] = useState(academy.dpia_signed_by ?? '');
  const [signedOn, setSignedOn] = useState(academy.dpia_signed_on ?? '');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const read = useQuery({ queryKey: ['academy', academy.id, 'settings'], queryFn: () => loadSettings(academy) });
  const signed = academy.dpia_signed_on !== null && !!academy.dpia_signed_by;
  const add = async () => {
    const ok = await save(async () => {
      const answer = await addPerson(academy.id, email, role, teamIds);
      if (answer === 'no_account') throw new Error('no_account');
    }, 'Person added');
    if (!ok) return;
    setEmail('');
    setRole('');
    setTeamIds([]);
  };
  return (
    <>
      <PageTitle title="Settings" />
      <Panel title="Academy">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="s-name" label="Name">
            <div className="flex gap-2"><Input id="s-name" className="h-11 text-base" value={name} onChange={(event) => setName(event.target.value)} /><Button variant="outline" className="min-h-11" disabled={saving || !name.trim() || name === academy.name} onClick={() => void save(() => changeAcademy(academy.id, { name: name.trim() }), 'Name changed')}>Save</Button></div>
          </Field>
          <Field id="s-level" label="Club Academy Scotland level" hint="Sets which standards are shown">
            <Choice id="s-level" value={academy.level ?? ''} onChange={(value) => void save(() => changeAcademy(academy.id, { level: value || null }), 'Level changed')} placeholder="Choose" options={(Object.keys(levelLabel) as Level[]).map((value) => ({ value, label: levelLabel[value] }))} />
          </Field>
        </div>
      </Panel>
      <Panel title="Data protection">
        <p className="mb-4 max-w-2xl text-sm text-muted-foreground">These hold sensitive information about children. The club needs a signed data protection impact assessment that covers each one before it is switched on.</p>
        <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <Field id="s-by" label="Signed by"><Input id="s-by" className="h-11 text-base" value={signedBy} onChange={(event) => setSignedBy(event.target.value)} /></Field>
          <Field id="s-on" label="On"><Input id="s-on" type="date" className="h-11 text-base" max={localDay()} value={signedOn} onChange={(event) => setSignedOn(event.target.value)} /></Field>
          <Button variant="outline" className="min-h-11" disabled={saving || !signedBy.trim() || !signedOn || (signedBy === academy.dpia_signed_by && signedOn === academy.dpia_signed_on)} onClick={() => void save(() => changeAcademy(academy.id, { dpia_signed_by: signedBy.trim(), dpia_signed_on: signedOn }), 'Assessment recorded')}>Record assessment</Button>
        </div>
        <div className="mt-5 divide-y divide-border">
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Growth measurements</span><span className="text-sm text-muted-foreground">Height, weight and growth bands</span></span><Switch checked={academy.growth_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { growth_enabled: on }), on ? 'Growth switched on' : 'Growth switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Report a concern</span><span className="text-sm text-muted-foreground">Needs a wellbeing officer. Test it with them before you tell anyone it's there.</span></span><Switch checked={academy.concerns_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { concerns_enabled: on }), on ? 'Concerns switched on' : 'Concerns switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Family recovery plans</span><span className="text-sm text-muted-foreground">The physio shares a plan and exercises, and families say how each day went</span></span><Switch checked={academy.recovery_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { recovery_enabled: on }), on ? 'Recovery plans switched on' : 'Recovery plans switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Daily check-ins</span><span className="text-sm text-muted-foreground">Sleep, energy, soreness and mood. A parent agrees first, and answers are deleted after 28 days</span></span><Switch checked={academy.checkins_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { checkins_enabled: on }), on ? 'Check-ins switched on' : 'Check-ins switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Drafted reviews</span><span className="text-sm text-muted-foreground">Coaches can ask for a first draft of a review. Goals and notes, with squad names taken out, go to an AI service (Google Gemini, through Lovable). Physio-only notes never do</span></span><Switch checked={academy.ai_drafts_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { ai_drafts_enabled: on }), on ? 'Drafting switched on' : 'Drafting switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Time on the ball</span><span className="text-sm text-muted-foreground">Families log practice outside the club, and coaches log training</span></span><Switch checked={academy.practice_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { practice_enabled: on }), on ? 'Time on the ball switched on' : 'Time on the ball switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Exams and school notes</span><span className="text-sm text-muted-foreground">Families add exam dates, which coaches see. School notes stay with the education officer, the head of academy and the wellbeing officers</span></span><Switch checked={academy.school_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { school_enabled: on }), on ? 'Exams and school notes switched on' : 'Exams and school notes switched off')} /></label>
          <label className="flex min-h-14 items-center justify-between gap-4"><span><span className="block font-medium">Mind skills</span><span className="text-sm text-muted-foreground">A coach or sport psychologist sets one skill at a time, and the player says how it went</span></span><Switch checked={academy.mind_enabled} disabled={saving || !signed} onCheckedChange={(on) => void save(() => changeAcademy(academy.id, { mind_enabled: on }), on ? 'Mind skills switched on' : 'Mind skills switched off')} /></label>
        </div>
      </Panel>
      <Loaded read={read}>
        {({ people, squadIds, teams }) => {
          const squads = teams.filter((team) => squadIds.includes(team.id));
          return (
            <>
              <Panel title="Squads">
                <p className="mb-3 text-sm text-muted-foreground">Academy staff reach players only through the squads chosen here. Player cards and ratings are set per team; plain profiles suit academy squads.</p>
                {teams.length === 0 ? <Empty>The club has no teams yet.</Empty> : (
                  <ul className="divide-y divide-border">
                    {teams.map((team) => (
                      <li key={team.id}><label className="flex min-h-12 items-center justify-between gap-4"><span>{team.name} <span className="text-sm text-muted-foreground">{team.age_group}</span></span><Switch checked={squadIds.includes(team.id)} disabled={saving} onCheckedChange={(on) => void save(() => setSquad(academy.id, team.id, on), on ? `${team.name} added` : `${team.name} removed`)} /></label></li>
                    ))}
                  </ul>
                )}
              </Panel>
              <Panel title="People">
                <ul className="divide-y divide-border">
                  {people.map((person) => (
                    <li key={person.membership_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                      <span className="min-w-0 flex-1 basis-48"><span className="block font-medium">{person.person_name}</span><span className="block truncate text-muted-foreground">{person.person_email}</span></span>
                      <span>{roleLabel[person.role] ?? person.role}<span className="block text-xs text-muted-foreground">{(person.team_ids as string[] | null)?.length ? teams.filter((team) => person.team_ids.includes(team.id)).map((team) => team.name).join(', ') : 'Every squad'}{(person.ends_on as string | null) ? `, until ${dayText(person.ends_on, true)}` : ''}</span></span>
                      <Button variant="outline" size="sm" className="min-h-11" disabled={saving} onClick={() => (removing === person.membership_id ? void save(() => removePerson(person.membership_id), 'Role removed').then(() => setRemoving(null)) : setRemoving(person.membership_id))}>{removing === person.membership_id ? 'Remove this role' : 'Remove'}</Button>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 space-y-4 border-t border-border pt-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="a-email" label="Add someone by email" hint="They need an Origin Sports account first"><Input id="a-email" type="email" className="h-11 text-base" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
                    <Field id="a-role" label="Role"><Choice id="a-role" value={role} onChange={setRole} placeholder="Choose" options={ROLES_TO_GIVE.map((value) => ({ value, label: roleLabel[value]! }))} /></Field>
                  </div>
                  {squads.length > 1 && ['academy_coach', 'physio', 'analyst', 'academy_staff', 'education_officer', 'psychologist'].includes(role) ? (
                    <fieldset><legend className="mb-1 text-sm font-medium">Squads. Leave all unticked for every squad.</legend><div className="flex flex-wrap gap-x-5">{squads.map((team) => <label key={team.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={teamIds.includes(team.id)} onChange={(event) => setTeamIds((now) => (event.target.checked ? [...now, team.id] : now.filter((id) => id !== team.id)))} />{team.name}</label>)}</div></fieldset>
                  ) : null}
                  <Button className="min-h-11" disabled={saving || !email.trim() || !role} onClick={() => void add()}>Add person</Button>
                </div>
              </Panel>
            </>
          );
        }}
      </Loaded>
    </>
  );
}

export default function AcademySettings() {
  return <AcademyShell area="settings">{(context) => <SettingsBody key={context.academy.updated_at} {...context} />}</AcademyShell>;
}
