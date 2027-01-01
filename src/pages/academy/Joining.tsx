import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { contactsOf, finished, healthText, joiningSummary, listText, mostUrgent, telLink, treatmentText, type JoiningRow } from '@/lib/academy/joining';
import { dayText } from '@/lib/academy/rules';
import { permissionWords } from '@/lib/media';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadJoining, loadJoiningCard, putRight, remindedText, remindJoining } from '@/services/academyJoiningService';

const Call = ({ phone, name }: { phone: string; name: string }) => <a href={telLink(phone)} aria-label={`Call ${name}`} className="inline-flex min-h-11 items-center gap-2 font-medium underline underline-offset-4"><Phone className="h-4 w-4" aria-hidden />{phone}</a>;

function CardSheet({ row, onClose }: { row: JoiningRow; onClose: () => void }) {
  // Read afresh each time and dropped when closed: it is a child's health.
  const read = useQuery({ queryKey: ['academy', 'joining-card', row.player], queryFn: () => loadJoiningCard(row.player), gcTime: 0, staleTime: 0 });
  return (
    <Sheet title={shownName({ id: row.player, name: row.name, team_id: row.teamId })} detail={row.team} onClose={onClose}>
      <Loaded read={read}>
        {(card) => (
          <div className="space-y-5 text-sm">
            <section><h3 className="text-base font-semibold">Who to call</h3>
              {contactsOf(card).length === 0 ? <p className="text-warning">Nobody yet. Ask the family.</p> : <ol>{contactsOf(card).map((person) => <li key={person.name + person.phone} className="flex flex-wrap items-center justify-between gap-2"><span>{person.name}{person.who ? `, ${person.who}` : ''}</span><Call phone={person.phone} name={person.name} /></li>)}</ol>}
            </section>
            <section className="space-y-1"><h3 className="text-base font-semibold">Health and food</h3>
              <p className={card.healthAt || card.conditions ? 'whitespace-pre-wrap' : 'text-warning'}>{healthText(card)}</p>
              {card.treatment ? <p className="whitespace-pre-wrap">What to do: {card.treatment}</p> : null}
              {card.dietary ? <p className="whitespace-pre-wrap">Food: {card.dietary}</p> : null}
              <p>{treatmentText(card)}</p>
              {card.healthAt ? <p className="text-muted-foreground">Checked by the family on {dayText(card.healthAt, true)}</p> : null}
            </section>
            <section><h3 className="text-base font-semibold">Permission</h3>
              <ul>{card.permissions.map(({ kind, state }) => <li key={kind} className="flex min-h-9 items-center justify-between gap-3">{permissionWords[kind].title}{state === 'yes' ? <Tag tone="good">Yes</Tag> : state === 'no' ? <Tag tone="bad">No</Tag> : <Tag tone="warn">Not answered</Tag>}</li>)}</ul>
            </section>
            {card.adults.length ? <section><h3 className="text-base font-semibold">Parents and carers on Origin</h3>
              <ul className="space-y-2">{card.adults.map((person, at) => <li key={at}><span className="block">{person.name}</span>{person.email ? <a href={`mailto:${person.email}`} className="inline-flex min-h-11 items-center break-all underline underline-offset-4">{person.email}</a> : null}</li>)}</ul></section> : null}
          </div>
        )}
      </Loaded>
    </Sheet>
  );
}

function JoiningBody({ academy, access }: AcademyContext) {
  const { save, saving } = useSave();
  const { toast } = useToast();
  const [team, setTeam] = useState('');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [reminding, setReminding] = useState(false);
  const read = useQuery({ queryKey: ['academy', academy.id, 'joining'], queryFn: () => loadJoining(academy.id), enabled: academy.joining_enabled });
  if (!academy.joining_enabled) {
    return <><PageTitle title="Joining" /><Panel><p className="text-sm">The joining form is off. It asks each family for emergency contacts, health and food details, permissions and kit sizes.</p><p className="mt-2 text-sm text-muted-foreground">Switch it on in Settings once your data protection assessment covers it.</p>{access.head ? <Button className="mt-4 min-h-11" asChild><Link to={`/academy/${academy.id}/settings`}>Open Settings</Link></Button> : null}</Panel></>;
  }
  return (
    <Loaded read={read}>
      {(rows) => {
        const teams = [...new Map(rows.map((row) => [row.teamId, row.team]))].map(([value, label]) => ({ value, label }));
        const squad = rows.filter((row) => !team || row.teamId === team);
        const sum = joiningSummary(squad);
        const shown = mostUrgent(squad).filter((row) => all || !finished(row) || row.wrong);
        const row = rows.find((entry) => entry.player === open);
        const remind = async () => {
          setReminding(true);
          const reached = await remindJoining([...new Set(squad.filter((entry) => entry.linked && !finished(entry)).map((entry) => entry.teamId))]).catch(() => null);
          toast({ title: remindedText(reached) });
          setReminding(false);
          void read.refetch();
        };
        return (
          <>
            <PageTitle title="Joining" detail={`${sum.finished} of ${sum.people} players finished. ${sum.noContact ? `${sum.noContact} ${sum.noContact === 1 ? 'has' : 'have'} nobody to call.` : 'Everyone has somebody to call.'}`}
              action={<Button className="min-h-11" disabled={reminding || sum.canRemind === 0} onClick={() => void remind()}>{reminding ? 'Sending…' : 'Remind families'}</Button>} />
            {teams.length > 1 ? <Field id="j-team" label="Squad"><Choice id="j-team" value={team} onChange={setTeam} options={[{ value: '', label: 'Every squad' }, ...teams]} /></Field> : null}
            <Panel>
              {squad.length === 0 ? <Empty>No players to show.</Empty> : shown.length === 0 ? <Empty>Everyone has finished.</Empty> : (
                <ul className="divide-y divide-border">
                  {shown.map((entry) => {
                    const name = shownName({ id: entry.player, name: entry.name, team_id: entry.teamId });
                    return (
                      <li key={entry.player} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                        <span className="min-w-0 flex-1 basis-56">
                          <span className="block text-base font-medium">{name}{team ? '' : <span className="text-sm font-normal text-muted-foreground">, {entry.team}</span>}</span>
                          {!entry.linked ? <span className="block text-warning">No parent on Origin yet. Send them their code from Squad.</span> : null}
                          {entry.missing.length ? <span className="block">Missing: {listText(entry.missing)}</span> : null}
                          {entry.toCheck.length ? <span className="block text-muted-foreground">To check for this season: {listText(entry.toCheck)}</span> : null}
                          {entry.remindedAt && !finished(entry) ? <span className="block text-muted-foreground">Reminded on {dayText(entry.remindedAt)}</span> : null}
                          {entry.wrong ? <span className="mt-1 block">The family say: "{entry.wrong}" <button type="button" className="min-h-11 underline underline-offset-4" disabled={saving} onClick={() => void save(() => putRight(entry.player), 'Cleared')}>I've put this right</button></span> : null}
                        </span>
                        {entry.missing.includes('contacts') ? <Tag tone="bad">Nobody to call</Tag> : finished(entry) ? <Tag tone="good">Finished</Tag> : null}
                        {entry.mayOpen ? <Button variant="outline" size="sm" className="min-h-11" aria-label={`Open ${name}`} onClick={() => setOpen(entry.player)}>Open</Button> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
              {squad.some((entry) => finished(entry) && !entry.wrong) ? <Button variant="ghost" className="mt-2 min-h-11" aria-pressed={all} onClick={() => setAll((now) => !now)}>{all ? 'Hide finished' : 'Show finished too'}</Button> : null}
            </Panel>
            {squad.length > 0 && !squad.some((entry) => entry.mayOpen) ? <p className="text-sm text-muted-foreground">You see what is missing. The answers are for the staff who look after the players.</p> : null}
            {row ? <CardSheet row={row} onClose={() => setOpen(null)} /> : null}
          </>
        );
      }}
    </Loaded>
  );
}

export default function Joining() {
  return <AcademyShell area="joining">{(context) => <JoiningBody {...context} />}</AcademyShell>;
}
