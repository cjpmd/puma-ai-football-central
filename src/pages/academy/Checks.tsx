import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { checkLines, checksDue, checksNote, checksSummary, checkTone, type CheckLine, type StaffChecks } from '@/lib/academy/checks';
import { dayText, localDay, roleLabel } from '@/lib/academy/rules';
import type { Academy } from '@/services/academyService';
import { loadStaffChecks, saveStaffChecks, type StaffCheckRow } from '@/services/academyCurriculumService';

function RecordSheet({ academy, person, onClose }: { academy: Academy; person: StaffCheckRow; onClose: () => void }) {
  const { save, saving } = useSave();
  const today = localDay();
  const { background_on, background_again_on, references_on, wellbeing_on, policy_on, first_aid_until, licence, licence_until } = person;
  const [form, setForm] = useState<StaffChecks>({ background_on, background_again_on, references_on, wellbeing_on, policy_on, first_aid_until, licence, licence_until });
  const day = (key: Exclude<keyof StaffChecks, 'licence'>, label: string, extras: { past?: boolean; hint?: string } = {}) => (
    <Field id={`k-${key}`} label={label} {...(extras.hint ? { hint: extras.hint } : {})}>
      <Input id={`k-${key}`} type="date" className="h-11 text-base" {...(extras.past ? { max: today } : {})} value={form[key] ?? ''} onChange={(event) => setForm((now) => ({ ...now, [key]: event.target.value || null }))} />
    </Field>
  );
  const check = academy.book.background_check;
  return (
    <Sheet title={person.person_name} detail="Leave a day empty if it hasn't been done." onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        {day('background_on', `${check.charAt(0).toUpperCase()}${check.slice(1)} confirmed`, { past: true, hint: 'The day you confirmed it. Never what it said.' })}
        {day('background_again_on', 'Check it again on', { hint: 'If your club renews it.' })}
        {day('references_on', 'References taken up', { past: true })}
        {day('wellbeing_on', 'Child wellbeing training done', { past: true })}
        {day('policy_on', 'Wellbeing policy signed', { past: true })}
        {day('first_aid_until', 'First aid runs out')}
        <Field id="k-licence" label="Coaching licence" hint="For example: UEFA C"><Input id="k-licence" className="h-11 text-base" maxLength={120} value={form.licence ?? ''} onChange={(event) => setForm((now) => ({ ...now, licence: event.target.value }))} /></Field>
        {day('licence_until', 'Licence runs out')}
      </div>
      <Button className="min-h-11 w-full" disabled={saving} onClick={() => void save(() => saveStaffChecks(academy.id, person.user_id, form), 'Checks saved').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Save'}</Button>
    </Sheet>
  );
}

const Lines = ({ lines }: { lines: CheckLine[] }) => (
  <dl className="grid gap-x-8 sm:grid-cols-2">
    {lines.map((line) => (
      <div key={line.key} className="flex items-center justify-between gap-3 border-t border-border py-2.5 text-sm">
        <dt>{line.label}</dt>
        <dd className="text-right">{line.state === 'ok' || line.state === 'not_asked' ? <span className="text-muted-foreground">{line.text}</span> : <Tag tone={checkTone[line.state]}>{line.text}</Tag>}</dd>
      </div>
    ))}
  </dl>
);

function ChecksBody({ academy, access }: AcademyContext) {
  const { user } = useAuth();
  const me = user?.id ?? '';
  const today = localDay();
  const [open, setOpen] = useState<string | null>(null);
  const [recording, setRecording] = useState<StaffCheckRow | null>(null);
  const read = useQuery({ queryKey: ['academy', academy.id, 'checks'], queryFn: () => loadStaffChecks(academy.id) });
  return (
    <Loaded read={read}>
      {(rows) => {
        const mine = rows.find((row) => row.user_id === me);
        const people = rows.map((row) => ({ row, lines: checkLines(row, academy.book, today) }));
        const needing = people.filter(({ lines }) => checksDue(lines).length > 0).length;
        return (
          <>
            <PageTitle title="Staff checks" detail={!access.leads ? 'Your own checks. Only you and the academy leaders see them.' : needing === 0 ? 'Everyone is up to date.' : `${needing} of ${people.length} staff have something to sort out.`} />
            {access.leads ? (
              <Panel title="Everyone who works here">
                {people.length === 0 ? <Empty>Nobody yet. Add them in Settings.</Empty> : (
                  <ul className="divide-y divide-border">
                    {[...people].sort((one, two) => checksDue(two.lines).length - checksDue(one.lines).length).map(({ row, lines }) => {
                      const summary = checksSummary(lines);
                      const due = checksDue(lines);
                      const shown = open === row.user_id;
                      return (
                        <li key={row.user_id} className="py-3">
                          <div className="flex flex-wrap items-center gap-3 text-sm">
                            <span className="min-w-0 flex-1 basis-56">
                              <span className="text-base font-medium">{row.person_name}</span>
                              <span className="block text-muted-foreground">{row.roles.map((role) => roleLabel[role] ?? role).join(', ')}</span>
                              {due.length && !shown ? <span className="mt-0.5 block">{due.map((line) => line.label).join(', ')}</span> : null}
                            </span>
                            <Tag tone={summary.tone}>{summary.text}</Tag>
                            <Button variant="ghost" size="sm" className="min-h-11" aria-expanded={shown} aria-label={`${shown ? 'Close' : 'See'} ${row.person_name}'s checks`} onClick={() => setOpen(shown ? null : row.user_id)}>{shown ? 'Close' : 'See all'}</Button>
                            {row.user_id === me ? null : <Button variant="outline" size="sm" className="min-h-11" aria-label={`Record ${row.person_name}'s checks`} onClick={() => setRecording(row)}>Record</Button>}
                          </div>
                          {shown ? <div className="mt-3"><Lines lines={lines} />{row.user_id === me ? <p className="mt-2 text-sm text-muted-foreground">Someone else who leads the academy records yours.</p> : row.updated_by_name ? <p className="mt-2 text-xs text-muted-foreground">Last changed by {row.updated_by_name}, {dayText(row.updated_at, true)}</p> : null}</div> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="mt-4 text-sm text-muted-foreground">{checksNote(academy.book)} Scouts' checks are in Recruitment.</p>
              </Panel>
            ) : mine ? (
              <Panel title="Yours"><Lines lines={checkLines(mine, academy.book, today)} /><p className="mt-4 text-sm text-muted-foreground">Something wrong or out of date? Ask the head of academy or the administrator, who record these.</p></Panel>
            ) : <Panel><Empty>Nothing recorded for you.</Empty></Panel>}
            {recording ? <RecordSheet academy={academy} person={recording} onClose={() => setRecording(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Checks() {
  return <AcademyShell area="checks">{(context) => <ChecksBody {...context} />}</AcademyShell>;
}
