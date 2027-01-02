import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Choice, Empty, Field, Panel, Sheet, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { dayText, problemText } from '@/lib/academy/rules';
import { kilometres, type TeamMedia } from '@/lib/media';
import { askPlayerData, DEMO_NOTE, eventFor, firstMatches, isDemo, keepWaiting, leaveWaiting, loadInbox, problemWords, savePeople, type Inbox, type WaitingSession } from '@/lib/playerdata';
import { describedPath } from '@/lib/described';
import { useNavigate } from '@/lib/router-compat';
import { shownName } from '@/lib/playerNames';
import { formatPlayerName } from '@/utils/nameUtils';

const REFRESH = ['media'];
/** The whole name and squad number: the wrong choice gives one player another's numbers. */
const whole = (player: TeamMedia['players'][number]) => `${formatPlayerName(player.name, 'fullName')}${player.number === null ? '' : ` (${player.number})`}`;

function MatchPlayers({ team, media, people, onClose }: { team: string; media: TeamMedia; people: Inbox['people']; onClose: () => void }) {
  const { save, saving } = useSave();
  const [start] = useState(() => firstMatches(people, media.players));
  const [chosen, setChosen] = useState<Record<string, string>>(Object.fromEntries(start.map((entry) => [entry.id, entry.player])));
  const [checked, setChecked] = useState(false);
  const left = start.filter((entry) => !chosen[entry.id]).length;
  const used = Object.values(chosen).filter((player) => player && player !== 'out');
  const twice = media.players.find((player) => used.filter((entry) => entry === player.id).length > 1);
  const waits = (player: string | undefined) => { const found = media.players.find((entry) => entry.id === player); return found && !found.mayTrack ? found : null; };
  // What needs a decision comes first.
  const order = [...start].sort((a, b) => Number(!!a.player) - Number(!!b.player));
  return (
    <Sheet title="Match players" detail="You do this once. After that Origin goes by PlayerData's own record of each player, even if a name changes." onClose={onClose}>
      <ul className="divide-y divide-border">
        {order.map((entry) => (
          <li key={entry.id} className="space-y-2 py-3">
            <Field id={`match-${entry.id}`} label={entry.name}>
              <Choice id={`match-${entry.id}`} value={chosen[entry.id] ?? ''} onChange={(player) => { setChosen({ ...chosen, [entry.id]: player }); setChecked(false); }} placeholder="Choose who this is" options={[{ value: 'out', label: 'Leave out' }, ...media.players.map((player) => ({ value: player.id, label: whole(player) }))]} />
            </Field>
            {chosen[entry.id] ? null : <p className="text-sm text-warning">{entry.why === 'shared' ? 'PlayerData has this name twice. Choose which is which.' : 'No one player has this name. Choose who it is, or leave them out.'}</p>}
            {waits(chosen[entry.id]) ? <p className="text-sm text-warning">No permission for a tracker yet, so none of their numbers are kept.</p> : null}
          </li>
        ))}
      </ul>
      {twice ? <p role="alert" className="text-sm text-destructive">{whole(twice)} is chosen twice.</p> : null}
      <label htmlFor="names-checked" className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id="names-checked" checked={checked} onCheckedChange={(on) => setChecked(on === true)} />I've checked every name</label>
      <Button className="min-h-11 w-full" disabled={saving || !checked || left > 0 || !!twice} onClick={() => void save(() => savePeople(supabase, team, start.map((entry) => ({ id: entry.id, player: chosen[entry.id] === 'out' ? null : chosen[entry.id]! }))), 'Players matched', REFRESH).then((saved) => saved && onClose())}>{left > 0 ? `${left} still to choose` : `Save ${used.length} ${used.length === 1 ? 'player' : 'players'}`}</Button>
    </Sheet>
  );
}

function CheckSession({ team, media, session, onClose }: { team: string; media: TeamMedia; session: WaitingSession; onClose: () => void }) {
  const { save, saving } = useSave();
  const navigate = useNavigate();
  const kept = useRef('');
  const [event, setEvent] = useState(() => eventFor(session, media.events));
  const words = (id: string) => { const found = media.events.find((entry) => entry.id === id); return found ? `${found.match ? 'v ' : ''}${found.title}` : session.title; };
  const [label, setLabel] = useState(() => words(event));
  const names = new Map(media.players.map((player) => [player.id, shownName({ ...player, teamId: team })]));
  const good = session.rows.filter((row) => !row.problem).sort((a, b) => (names.get(a.player) ?? '').localeCompare(names.get(b.player) ?? ''));
  return (
    <Sheet title="Check this session" detail={`${dayText(session.day, true)}, from PlayerData. Make sure each player's numbers look like theirs: vests get swapped.`} onClose={onClose}>
      <Field id="waiting-event" label="Match or session" hint={event ? 'Minutes come from Origin, if the match has them.' : 'If it was something on your calendar, choose it.'}>
        <Choice id="waiting-event" value={event} onChange={(id) => { setEvent(id); setLabel(words(id)); }} placeholder="Not on the calendar" options={media.events.map((entry) => ({ value: entry.id, label: `${dayText(entry.day)}: ${entry.match ? 'v ' : ''}${entry.title}` }))} />
      </Field>
      <Field id="waiting-label" label="What families will see it called"><Input id="waiting-label" className="h-11" maxLength={120} value={label} onChange={(change) => setLabel(change.target.value)} /></Field>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-2 pr-3 font-medium">Player</th><th scope="col" className="px-2 py-2 text-right font-medium">Distance</th><th scope="col" className="px-2 py-2 text-right font-medium">Sprints</th><th scope="col" className="py-2 pl-2 text-right font-medium">Top km/h</th></tr></thead>
          <tbody>{good.map((row) => <tr key={row.player} className="border-t border-border tabular-nums"><th scope="row" className="py-2 pr-3 text-left font-normal">{names.get(row.player)}</th><td className="px-2 text-right">{row.distance === null ? '' : kilometres(row.distance)}</td><td className="px-2 text-right">{row.sprints}</td><td className="pl-2 text-right">{row.topSpeed?.toFixed(1)}</td></tr>)}</tbody>
        </table>
      </div>
      <Button className="min-h-11 w-full" disabled={saving || !label.trim() || good.length === 0} onClick={() => void save(async () => { kept.current = await keepWaiting(supabase, session.id, event || null, label.trim()); }, 'Checked. Families see nothing until it is shared.', REFRESH).then((saved) => { if (!saved) return; onClose(); if (kept.current) navigate(describedPath('report', kept.current)); })}>Looks right, keep {good.length} {good.length === 1 ? 'player' : 'players'}</Button>
    </Sheet>
  );
}

/** What has come from the club's PlayerData for this team and waits for a coach. Nothing is drawn for a team that isn't linked. */
export function NewSessions({ team, media }: { team: string; media: TeamMedia }) {
  const client = useQueryClient();
  const { save, saving } = useSave();
  const read = useQuery({ queryKey: ['media', 'inbox', team], queryFn: () => loadInbox(supabase, team), enabled: media.adds && media.numbersOn, retry: 1 });
  const [looking, setLooking] = useState(false);
  const [said, setSaid] = useState('');
  const [matching, setMatching] = useState(false);
  const [checking, setChecking] = useState<string | null>(null);
  const begun = useRef(false);
  const inbox = read.data;
  const look = async (pressed: boolean, quiet = false) => {
    setLooking(true);
    setSaid('');
    try {
      const { arrived = 0, more = false } = await askPlayerData(supabase, { action: 'check', team, pressed });
      if ((pressed && !quiet) || arrived > 0) setSaid(`${arrived === 0 ? 'Nothing new.' : `${arrived} new ${arrived === 1 ? 'session' : 'sessions'}.`}${more ? ' There are more: look again in a moment.' : ''}`);
      await client.invalidateQueries({ queryKey: ['media', 'inbox', team] });
    } catch (error) {
      setSaid(problemText(error));
    } finally {
      setLooking(false);
    }
  };
  const should = !!inbox?.linked && inbox.working;
  useEffect(() => {
    if (!should || begun.current) return;
    begun.current = true;
    void look(false);
    // Once for each time the page is opened. The database decides whether it is too soon.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [should]);
  if (read.error) return <Panel title="New from PlayerData"><p role="alert" className="text-sm">What's waiting couldn't be loaded.</p><Button variant="outline" className="mt-3 min-h-11" onClick={() => void read.refetch()}>Try again</Button></Panel>;
  if (!inbox?.linked) return null;
  const names = new Map(media.players.map((player) => [player.id, shownName({ ...player, teamId: team })]));
  const toMatch = inbox.people.filter((person) => !person.checked).length;
  const open = inbox.sessions.find((session) => session.id === checking);
  return (
    <Panel title="New from PlayerData" {...(inbox.working ? { action: <Button variant="outline" className="min-h-11" disabled={looking} onClick={() => void look(true)}>{looking ? 'Looking…' : 'Look for new sessions'}</Button> } : {})}>
      {isDemo(team) ? <p className="mb-3 max-w-xl text-xs text-muted-foreground">{DEMO_NOTE}</p> : null}
      <p aria-live="polite" className="text-sm text-muted-foreground">{said}</p>
      {inbox.working ? null : <p className="text-sm text-warning">The club's PlayerData sign-in has stopped working. A club administrator can ask for it again. Until then, import the file instead.</p>}
      {toMatch > 0 ? <div className="my-3 space-y-3"><p className="max-w-xl text-sm">{toMatch} {toMatch === 1 ? 'name' : 'names'} from PlayerData to match with your players. Their numbers come in once you have.</p><Button className="min-h-11" onClick={() => setMatching(true)}>Match players</Button></div> : null}
      {inbox.sessions.length === 0 ? <Empty>Nothing is waiting to be checked.</Empty> : (
        <ul className="divide-y divide-border">
          {inbox.sessions.map((session, at) => {
            const good = session.rows.filter((row) => !row.problem).length;
            return (
              <li key={session.id} className="space-y-2 py-4">
                <div><h3 className="font-medium">{session.title}</h3><p className="text-sm text-muted-foreground">{dayText(session.day, true)} at {new Date(session.startsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })}. Numbers for {good} {good === 1 ? 'player' : 'players'}</p></div>
                <ul className="space-y-1 text-sm">
                  {session.unmatched > 0 ? <li className="text-warning">{session.unmatched} {session.unmatched === 1 ? "athlete isn't" : "athletes aren't"} matched yet</li> : null}
                  {session.rows.filter((row) => row.problem).map((row) => <li key={row.player} className="text-warning">{problemWords[row.problem!](names.get(row.player) ?? 'A player')}</li>)}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button variant={toMatch > 0 || at > 0 ? 'outline' : 'default'} className="min-h-11" disabled={good === 0} aria-label={`Check ${session.title}, ${dayText(session.day)}`} onClick={() => setChecking(session.id)}>Check it</Button>
                  <Button variant="outline" className="min-h-11" disabled={saving} aria-label={`Leave out ${session.title}, ${dayText(session.day)}`} onClick={() => confirm("Leave this session out? It won't come in again.") && void save(() => leaveWaiting(supabase, session.id), 'Left out', REFRESH)}>Leave it out</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {toMatch === 0 && inbox.people.length > 0 ? <Button variant="outline" className="mt-3 min-h-11" onClick={() => setMatching(true)}>Change who is matched</Button> : null}
      {matching ? <MatchPlayers team={team} media={media} people={inbox.people} onClose={() => { setMatching(false); if (inbox.working) void look(true, true); }} /> : null}
      {open ? <CheckSession team={team} media={media} session={open} onClose={() => setChecking(null)} /> : null}
    </Panel>
  );
}
