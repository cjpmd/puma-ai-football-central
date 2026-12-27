import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AcademyShell, areaPath, type AcademyContext } from '@/components/academy/AcademyShell';
import { Aftercare } from '@/components/academy/Aftercare';
import { CheckinsPanel } from '@/components/academy/CheckinsPanel';
import { ReportConcern } from '@/components/academy/ReportConcern';
import { Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { dayText, problemText } from '@/lib/academy/rules';
import { caseSystem } from '@/lib/academy/scouting';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadConcerns, loadPlayers, markRecorded, openConcern, type ConcernRow } from '@/services/academyService';

type Opened = { row: ConcernRow; words: Awaited<ReturnType<typeof openConcern>> };

function ConcernSheet({ opened, system, teamId, onClose }: { opened: Opened; system: string; teamId: string | null; onClose: () => void }) {
  const { save, saving } = useSave();
  const [reference, setReference] = useState(opened.row.comet_reference ?? '');
  const { words, row } = opened;
  return (
    <Sheet title={`Concern ${row.number}`} detail="Your opening of this has been recorded." onClose={onClose}>
      <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-sm">
        <dt className="text-muted-foreground">About</dt><dd>{words.player_name ? shownName({ name: words.player_name, team_id: teamId }) : words.about ?? 'Not said'}</dd>
        <dt className="text-muted-foreground">Reported by</dt><dd>{words.reporter_name}, {dayText(words.reported_at, true)}</dd>
      </dl>
      <p className="whitespace-pre-line rounded-lg bg-secondary p-3">{words.body}</p>
      {row.recorded_at ? (
        <p className="text-sm">In {system} as {row.comet_reference}, noted {dayText(row.recorded_at, true)}.</p>
      ) : (
        <>
          <Field id="comet" label={`${system} reference`} hint={`Keep the case notes in ${system}. This only marks the concern as recorded there.`}><Input id="comet" className="h-11 text-base" value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
          <Button className="min-h-11" disabled={saving || !reference.trim()} onClick={() => void save(() => markRecorded(row.id, reference), 'Marked as recorded').then((ok) => ok && onClose())}>Mark as recorded</Button>
        </>
      )}
    </Sheet>
  );
}

function OfficerPanel({ academyId, system }: { academyId: string; system: string }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const [opened, setOpened] = useState<Opened | null>(null);
  const read = useQuery({ queryKey: ['academy', academyId, 'concerns'], queryFn: () => loadConcerns(academyId) });
  const open = async (row: ConcernRow) => {
    try {
      // Opening is recorded, so it happens on this press and is never fetched ahead or kept.
      setOpened({ row, words: await openConcern(row.id) });
      void client.invalidateQueries({ queryKey: ['academy', academyId] });
    } catch (error) {
      toast({ title: "It couldn't be opened", description: problemText(error), variant: 'destructive' });
    }
  };
  return (
    <Loaded read={read}>
      {({ concerns, openings }) => (
        <>
          <Panel title="Concerns">
            {concerns.length === 0 ? <Empty>None have been reported.</Empty> : (
              <ul className="divide-y divide-border">
                {concerns.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className="font-semibold">Concern {row.number}</span>
                    <span className="min-w-0 flex-1 text-muted-foreground">Reported {dayText(row.reported_at, true)}{row.received_by_name ? `, first opened by ${row.received_by_name}` : ''}</span>
                    {row.recorded_at ? <Tag tone="good">Case notes kept</Tag> : row.received_at ? <Tag tone="warn">No case notes yet</Tag> : <Tag tone="bad">New</Tag>}
                    <Button variant="outline" className="min-h-11" onClick={() => void open(row)}>Open</Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Who has opened them">
            {openings.length === 0 ? <Empty>Nobody yet.</Empty> : (
              <ul className="divide-y divide-border text-sm">
                {openings.map((entry, i) => <li key={`${entry.opened_at}-${i}`} className="flex flex-wrap gap-x-4 py-2"><span className="font-medium">Concern {entry.number}</span><span className="flex-1">{entry.opened_by_name}</span><span className="text-muted-foreground">{new Date(entry.opened_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></li>)}
              </ul>
            )}
          </Panel>
          {opened ? <ConcernSheet opened={opened} system={system} teamId={null} onClose={() => setOpened(null)} /> : null}
        </>
      )}
    </Loaded>
  );
}

function WellbeingBody({ academy, access }: AcademyContext) {
  const seesPlayers = access.head || access.coach || access.physio || access.officer;
  const players = useQuery({ queryKey: ['academy', academy.id, 'player-list'], queryFn: () => loadPlayers(academy.id), enabled: seesPlayers && academy.concerns_enabled });
  return (
    <>
      <PageTitle title="Wellbeing" detail={access.officer ? "Only this academy's wellbeing officers can open concerns." : 'Worried about a child or something you saw? Tell the wellbeing officer.'} />
      {academy.checkins_enabled && (access.coach || access.physio || access.officer) ? <CheckinsPanel academyId={academy.id} physio={access.physio} /> : null}
      {academy.concerns_enabled ? (
        <>
          {access.officer ? <OfficerPanel academyId={academy.id} system={caseSystem(academy.book)} /> : null}
          <Panel title="Report a concern">
            {players.error ? <p className="mb-3 text-sm text-amber-300">The player list couldn't be loaded. You can still send a concern: say who it's about.</p> : null}
            <ReportConcern academyId={academy.id} players={players.data ?? []} />
          </Panel>
        </>
      ) : (
        <Panel title="Concerns aren't taken here yet">
          <p className="text-sm">Speak to the academy's wellbeing officer directly. If a child is in immediate danger, call 999.</p>
          {access.head ? <Button asChild variant="outline" className="mt-4 min-h-11"><Link to={areaPath(academy.id, 'settings')}>Set this up in Settings</Link></Button> : null}
        </Panel>
      )}
      {access.officer ? <Aftercare academyId={academy.id} /> : null}
    </>
  );
}

export default function Wellbeing() {
  return <AcademyShell area="wellbeing">{(context) => <WellbeingBody {...context} />}</AcademyShell>;
}
