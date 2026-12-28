import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loaded, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAcademyTeams } from '@/hooks/useAcademyTeams';
import { useRunsTeam } from '@/hooks/useRunsTeam';
import { callUpLabel, clashesWith } from '@/lib/academy/squads';
import { dayText } from '@/lib/academy/rules';
import { formatPlayerName, nameDisplayOf } from '@/utils/nameUtils';
import { callUp, endCallUp, loadCallUpChoices, loadCallUpsFor, type CallUpChoice, type Occasion } from '@/services/academySquadsService';

export interface CallUpFor {
  occasion: Occasion;
  /** "U14s v Rovers" */
  title: string;
  teamId: string;
  date: string;
  type: string;
  startTime: string | null;
  endTime: string | null;
}
/** In the form their own team chose. Their squad stands beside it, so two alike are told apart. */
export const guestName = (player: { name: string; nameDisplay: string | null }) => formatPlayerName(player.name, nameDisplayOf(player.nameDisplay));
const keyOf = (occasion: Occasion) => ('eventId' in occasion ? occasion.eventId : occasion.tripId);

/** Choosing players from the academy's other squads for one match, session or trip. */
export function CallUpSheet({ event, onClose, onChanged }: { event: CallUpFor; onClose: () => void; onChanged?: () => void }) {
  const { save, saving } = useSave();
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState<CallUpChoice | null>(null);
  const read = useQuery({
    queryKey: ['academy', 'call-up', keyOf(event.occasion)],
    queryFn: async () => {
      const [choices, here] = await Promise.all([loadCallUpChoices(event.occasion), loadCallUpsFor(event.occasion)]);
      return { choices, here };
    },
  });
  const ask = async (player: CallUpChoice) => {
    const ok = await save(() => callUp(player.playerId, event.occasion, note), player.atOnce ? `${guestName(player)} is called up` : `Asked. ${player.teamName}'s coach will answer.`);
    if (!ok) return;
    setAsking(null);
    setNote('');
    onChanged?.();
  };
  return (
    <Sheet title="Players from other squads" detail={`${event.title}, ${dayText(event.date)}. The family is asked if they're going once a call-up is agreed.`} onClose={onClose}>
      <Loaded read={read}>
        {({ choices, here }) => {
          const wanted = search.trim().toLowerCase();
          const shown = choices.filter((player) => !wanted || player.name.toLowerCase().includes(wanted) || player.teamName.toLowerCase().includes(wanted));
          const groups: [string, CallUpChoice[]][] = [
            ['Available to this squad', shown.filter((player) => player.atOnce)],
            ...[...new Set(shown.filter((player) => !player.atOnce).map((player) => player.teamName))].map((team): [string, CallUpChoice[]] => [team, shown.filter((player) => !player.atOnce && player.teamName === team)]),
          ];
          return (
            <>
              {here.length > 0 ? (
                <ul className="divide-y divide-border rounded-lg bg-secondary px-3">
                  {here.map((player) => (
                    <li key={player.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <span className="min-w-0 flex-1 basis-40"><span className="block font-semibold">{guestName(player)}</span><span className="block text-muted-foreground">{player.teamName}{player.answerNote ? `. "${player.answerNote}"` : ''}</span>{player.medical ? <span className="mt-1 block font-medium text-amber-300">Medical: {player.medical}</span> : null}</span>
                      <Tag tone={player.status === 'agreed' ? 'good' : player.status === 'declined' ? 'bad' : 'warn'}>{callUpLabel[player.status]}</Tag>
                      {player.status === 'declined' ? null : <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Call off ${guestName(player)}`} onClick={() => void save(() => endCallUp(player.id), 'Called off').then((ok) => { if (ok) onChanged?.(); })}>Call off</Button>}
                    </li>
                  ))}
                </ul>
              ) : null}
              {asking ? (
                <div className="space-y-3 rounded-lg border border-border p-3">
                  <p className="font-semibold">Ask for {guestName(asking)}</p>
                  <label className="block text-sm" htmlFor="cu-note">A word for {asking.teamName}'s coach, if it helps</label>
                  <Input id="cu-note" className="h-11 text-base" maxLength={300} value={note} onChange={(change) => setNote(change.target.value)} />
                  <div className="flex gap-2"><Button className="min-h-11 flex-1" disabled={saving} onClick={() => void ask(asking)}>Ask</Button><Button variant="outline" className="min-h-11" onClick={() => setAsking(null)}>Back</Button></div>
                </div>
              ) : (
                <>
                  <Input className="h-11 text-base" aria-label="Find a player or squad" placeholder="Find a player or squad" value={search} onChange={(change) => setSearch(change.target.value)} />
                  {choices.length === 0 ? <p className="text-sm text-muted-foreground">There is nobody else to call up.</p> : shown.length === 0 ? <p className="text-sm text-muted-foreground">Nobody by that name.</p> : null}
                  {groups.filter(([, players]) => players.length).map(([group, players]) => (
                    <section key={group}>
                      <h3 className="text-sm font-semibold text-muted-foreground">{group}</h3>
                      <ul className="divide-y divide-border">
                        {players.map((player) => {
                          const clashes = clashesWith(event, player.commitments);
                          return (
                            <li key={player.playerId} className="flex items-center gap-3 py-2 text-sm">
                              <span className="min-w-0 flex-1">
                                <span className="block font-medium">{guestName(player)}{player.goalkeeper ? ', goalkeeper' : ''}</span>
                                {player.atOnce ? <span className="block text-muted-foreground">{player.teamName}</span> : null}
                                {player.approvalMissing ? <span className="block text-red-300">Too old for this squad until playing down is approved</span> : null}
                                {clashes.map((clash) => <span key={clash.text} className={`block ${clash.sameTime ? 'text-red-300' : 'text-amber-300'}`}>{clash.text}</span>)}
                              </span>
                              <Button size="sm" variant={player.atOnce ? 'default' : 'outline'} className="min-h-11" disabled={saving || player.approvalMissing} aria-label={`${player.atOnce ? 'Call up' : 'Ask for'} ${guestName(player)}`} onClick={() => (player.atOnce ? void ask(player) : setAsking(player))}>{player.atOnce ? 'Call up' : 'Ask'}</Button>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ))}
                </>
              )}
            </>
          );
        }}
      </Loaded>
    </Sheet>
  );
}

/** Where a team is picked: who is coming from another squad, and a way to ask for more. Nothing for a team outside an academy. */
export function GuestPlayers({ event, onChanged }: { event: CallUpFor; onChanged?: () => void }) {
  const academy = useAcademyTeams();
  const runs = useRunsTeam(event.teamId);
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const shows = runs === true && academy.has(event.teamId);
  const read = useQuery({ queryKey: ['academy', 'call-ups-for', keyOf(event.occasion)], queryFn: () => loadCallUpsFor(event.occasion), enabled: shows });
  if (!shows) return null;
  const here = (read.data ?? []).filter((player) => player.status !== 'declined');
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
      <p className="min-w-0 flex-1 basis-48">
        {read.error ? "Players from other squads couldn't be loaded." : here.length === 0 ? 'Short of players? Ask another squad.' : here.map((player) => `${guestName(player)} (${player.teamName}${player.status === 'asked' ? ', waiting' : ''})`).join(', ')}
      </p>
      <Button variant="outline" size="sm" className="min-h-11" onClick={() => setOpen(true)}>Players from other squads</Button>
      {open ? <CallUpSheet event={event} onClose={() => setOpen(false)} onChanged={() => { void client.invalidateQueries({ queryKey: ['academy', 'call-ups-for'] }); onChanged?.(); }} /> : null}
    </div>
  );
}
