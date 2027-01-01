import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Loaded, PageTitle, Panel, Tag } from '@/components/academy/parts';
import { QualificationList } from '@/components/staff/QualificationList';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { checkLines, checksSummary } from '@/lib/academy/checks';
import { localDay } from '@/lib/academy/rules';
import { duties, initials, inOrder, staffNote, worksWith, type StaffPerson } from '@/lib/academy/staff';
import { QUALIFICATIONS_NOTE, type Qualification } from '@/lib/qualifications';
import { Link } from '@/lib/router-compat';
import { loadStaffChecks, type StaffCheckRow } from '@/services/academyCurriculumService';
import { loadQualifications, loadStaffList, loadTeams } from '@/services/academySquadsService';

const reach = 'inline-flex min-h-11 items-center break-all underline underline-offset-4';

function Person({ person, checks, added, academy }: { person: StaffPerson; added: Qualification[] | undefined; checks: StaffCheckRow | undefined; academy: AcademyContext['academy'] }) {
  const summary = checks ? checksSummary(checkLines(checks, academy.book, localDay())) : null;
  return (
    <li className="flex gap-4 rounded-xl bg-card p-4 sm:p-5">
      <Avatar className="h-12 w-12 shrink-0"><AvatarImage src={person.photo ?? undefined} alt="" /><AvatarFallback>{initials(person.name)}</AvatarFallback></Avatar>
      <div className="min-w-0 flex-1 text-sm">
        <h2 className="text-lg font-semibold leading-6">{person.name}</h2>
        <ul className="mt-2 space-y-1.5">
          {duties(person).map((duty) => <li key={duty.what}><span className="font-medium">{duty.what}</span>{duty.where ? <span className="block text-muted-foreground">{duty.where}</span> : null}</li>)}
        </ul>
        {person.phone || person.email ? (
          <div className="mt-2 flex flex-wrap gap-x-5">
            {person.phone ? <a className={reach} href={`tel:${person.phone.replace(/[^\d+]/g, '')}`}>{person.phone}</a> : null}
            {person.email ? <a className={reach} href={`mailto:${person.email}`}>{person.email}</a> : null}
          </div>
        ) : null}
        <QualificationList items={added} name={person.name} />
        {summary ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2">
            <Link to={areaPath(academy.id, 'checks')} aria-label={`${person.name}'s checks: ${summary.text}`} className="inline-flex min-h-11 items-center gap-2">Checks <Tag tone={summary.tone}>{summary.text}</Tag></Link>
            {checks?.licence ? <span className="text-muted-foreground">{checks.licence}</span> : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

function StaffBody({ academy, access }: AcademyContext) {
  const [squad, setSquad] = useState('every');
  const [words, setWords] = useState('');
  const read = useQuery({
    queryKey: ['academy', academy.id, 'staff-list', access.leads],
    queryFn: async () => {
      const [people, added, teams, checks] = await Promise.all([loadStaffList(academy.id), loadQualifications(academy.id), loadTeams(academy.id), access.leads ? loadStaffChecks(academy.id) : []]);
      return { people: inOrder(people), added, teams, checks };
    },
  });
  return (
    <Loaded read={read}>
      {({ people, added, teams, checks }) => {
        const asked = words.trim().toLowerCase();
        const shown = people.filter((person) => (squad === 'every' || worksWith(person, squad)) && (!asked || [person.name, ...duties(person).map((duty) => duty.what)].some((text) => text.toLowerCase().includes(asked))));
        return (
          <>
            <PageTitle title="Staff" detail={people.length === 1 ? 'One person works here.' : `${people.length} people work here.`} action={access.head ? <Button variant="outline" className="min-h-11" asChild><Link to={areaPath(academy.id, 'settings')}>Add or remove people</Link></Button> : null} />
            {people.length > 1 ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
                <div><label className="sr-only" htmlFor="st-find">Find someone by name or role</label><Input id="st-find" type="search" placeholder="Name or role" className="h-11 text-base" value={words} onChange={(event) => setWords(event.target.value)} /></div>
                {teams.length > 1 ? <div><label className="sr-only" htmlFor="st-squad">Squad</label><Choice id="st-squad" value={squad} onChange={setSquad} options={[{ value: 'every', label: 'Every squad' }, ...teams.map((team) => ({ value: team.id, label: team.name }))]} /></div> : null}
              </div>
            ) : null}
            {shown.length === 0 ? <Panel><Empty>{people.length === 0 ? 'Nobody yet.' : 'Nobody matches that.'}</Empty></Panel> : (
              <ul className="grid items-start gap-4 lg:grid-cols-2">{shown.map((person) => <Person key={person.id} person={person} academy={academy} added={added.get(person.id)} checks={checks.find((entry) => entry.user_id === person.id)} />)}</ul>
            )}
            <p className="text-sm text-muted-foreground">{staffNote(access.head)}</p>
            <p className="text-sm text-muted-foreground">Qualifications and courses: {QUALIFICATIONS_NOTE.charAt(0).toLowerCase() + QUALIFICATIONS_NOTE.slice(1)}</p>
          </>
        );
      }}
    </Loaded>
  );
}

export default function Staff() {
  return <AcademyShell area="staff">{(context) => <StaffBody {...context} />}</AcademyShell>;
}
