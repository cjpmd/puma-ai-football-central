import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Empty, Field, Loaded, Panel, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { usePlayerDataReady } from '@/hooks/usePlayerData';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { askPlayerData, askSignins, DEMO_NOTE, endConnection, isDemo, loadConnection, logWords, saveLinks, signinWords, type Connection, type Signin } from '@/lib/playerdata';

const REFRESH = ['media'];
/** Off to PlayerData's own page. It sends them back to /playerdata. */
async function signIn(club: string) {
  const { address } = await askPlayerData(supabase, { action: 'signIn', club });
  if (!address) throw new Error("said: PlayerData couldn't be reached. Try again in a few minutes.");
  window.location.assign(address);
}

/** Who signs in, and a backup. Used to begin with, and again when somebody leaves. */
function WhoSignsIn({ club, now, onDone }: { club: string; now: Connection; onDone: () => void }) {
  const { save, saving } = useSave();
  const at = (place: Signin['place']) => now.signins.find((signin) => signin.place === place && signin.state !== 'left')?.person ?? '';
  const [first, setFirst] = useState(at('first'));
  const [backup, setBackup] = useState(at('backup'));
  const [agrees, setAgrees] = useState(now.connection !== null);
  const options = now.staff.map((person) => ({ value: person.id, label: person.id === now.me ? `${person.name} (you)` : person.name }));
  const mine = first === now.me && now.signins.find((signin) => signin.mine)?.state !== 'working';
  const submit = async () => {
    const saved = await save(() => askSignins(supabase, club, first, backup), mine ? 'Saved. Taking you to PlayerData.' : 'Saved. Ask them to open Video and numbers in Origin.', REFRESH);
    if (!saved) return;
    if (mine) await save(() => signIn(club), 'Opening PlayerData', REFRESH);
    onDone();
  };
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm text-muted-foreground">They need to be on the club's staff list in PlayerData. A coach or analyst is fine, and it adds nothing to whose numbers they can see in Origin.</p>
      <Field id="first" label="Signs in first"><Choice id="first" value={first} onChange={setFirst} placeholder="Choose somebody" options={options} /></Field>
      <Field id="backup" label="Backup" hint="If the first person leaves PlayerData, their sign-in stops working. The backup keeps the numbers coming."><Choice id="backup" value={backup} onChange={setBackup} placeholder="Nobody yet" options={options} /></Field>
      {first && first === backup ? <p role="alert" className="text-sm text-destructive">Choose two different people.</p> : null}
      {now.connection ? null : <label htmlFor="agrees" className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id="agrees" checked={agrees} onCheckedChange={(on) => setAgrees(on === true)} />{now.club} agrees to share its PlayerData numbers with Origin</label>}
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" disabled={saving || !agrees || !first || first === backup} onClick={() => void submit()}>{mine ? 'Sign in with PlayerData' : 'Ask them to sign in'}</Button>
        {now.connection ? <Button variant="outline" className="min-h-11" onClick={onDone}>Cancel</Button> : null}
      </div>
    </div>
  );
}

function Connect({ club, now }: { club: string; now: Connection }) {
  return (
    <>
      <Panel title="What Origin keeps">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Distance, high speed, sprints and top speed</li>
          <li>When each session was, and who a match was against</li>
          <li>Names in PlayerData, to match your players</li>
        </ul>
        <p className="mb-1 mt-4 text-sm font-medium">What it never asks for</p>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Where a player was on the pitch</li>
          <li>Heart rate</li>
          <li>Birth dates and email addresses</li>
        </ul>
        <p className="mt-4 max-w-xl text-sm text-muted-foreground">A PlayerData staff sign-in can open more than this. Origin asks only for what's listed, and never changes anything in PlayerData.</p>
      </Panel>
      <Panel title="Who signs in?">
        {now.signed ? <p className="mb-4 text-sm text-muted-foreground">Data protection assessment signed by {now.signed.by} on {dayText(now.signed.on, true)}.</p> : null}
        <WhoSignsIn club={club} now={now} onDone={() => undefined} />
      </Panel>
    </>
  );
}

/** Which of PlayerData's teams are which of Origin's. Only somebody signed in to PlayerData can see its teams. */
function Teams({ club, now, onDone }: { club: string; now: Connection; onDone: () => void }) {
  const { save, saving } = useSave();
  const read = useQuery({ queryKey: ['playerdata', 'clubs', club], queryFn: async () => (await askPlayerData(supabase, { action: 'clubs', club })).clubs ?? [], retry: false, staleTime: 60_000 });
  const [chosen, setChosen] = useState<Record<string, string>>(Object.fromEntries(now.links.map((link) => [link.id, link.team])));
  const today = localDay();
  const season = now.teams.map((team) => team.seasonStart).filter((day): day is string => !!day && day <= today && day >= addDays(today, -400)).sort()[0];
  const before = now.links.length > 0 ? now.connection?.startsOn : undefined;
  const [from, setFrom] = useState(before ?? today);
  return (
    <Loaded read={read}>
      {(outside) => {
        // Somebody else's sign-in may reach teams this person's doesn't. Those stay as they are.
        const unseen = now.links.filter((link) => !outside.some((entry) => entry.id === link.id));
        const links = [...unseen, ...outside.flatMap((entry) => (chosen[entry.id] ? [{ id: entry.id, name: entry.name, team: chosen[entry.id]! }] : []))];
        if (outside.length === 0) return <Empty>Your PlayerData sign-in isn't on any club's staff list. Ask whoever runs PlayerData at the club to add you, then open this again.</Empty>;
        return (
          <div className="max-w-xl space-y-4">
            <p className="text-sm text-muted-foreground">Anything left out never comes into Origin.</p>
            {outside.map((entry) => (
              <Field key={entry.id} id={`link-${entry.id}`} label={entry.name} hint={`${entry.players} ${entry.players === 1 ? 'player' : 'players'} in PlayerData`}>
                <Choice id={`link-${entry.id}`} value={chosen[entry.id] ?? ''} onChange={(team) => setChosen({ ...chosen, [entry.id]: team })} placeholder="Leave out" options={now.teams.map((team) => ({ value: team.id, label: team.name }))} />
              </Field>
            ))}
            {new Set(links.map((link) => link.team)).size < links.length ? <p className="text-sm text-warning">Two PlayerData teams go to the same Origin team. That's fine if they're one squad.</p> : null}
            <Field id="from" label="Bring in sessions from" hint="Sessions before this day are never asked for. Numbers come in only for players whose family has said yes to a tracker.">
              <Choice id="from" value={from} onChange={setFrom} options={[{ value: today, label: 'Today' }, ...(season && season !== today ? [{ value: season, label: `The start of the season, ${dayText(season, true)}` }] : []), ...(before && before !== today && before !== season ? [{ value: before, label: `${dayText(before, true)}, as now` }] : [])]} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" disabled={saving || links.length === 0} onClick={() => void save(() => saveLinks(supabase, club, from, links), "Teams linked. Each team's coaches can now match their players.", REFRESH).then((saved) => saved && onDone())}>{links.length === 0 ? 'Choose at least one team' : `Link ${links.length} ${links.length === 1 ? 'team' : 'teams'}`}</Button>
              {now.links.length > 0 ? <Button variant="outline" className="min-h-11" onClick={onDone}>Cancel</Button> : null}
            </div>
          </div>
        );
      }}
    </Loaded>
  );
}

function Disconnect({ club }: { club: string }) {
  const { save, saving } = useSave();
  const [asking, setAsking] = useState(false);
  const end = (remove: boolean) => void save(() => endConnection(supabase, club, remove), remove ? 'Disconnected, and its numbers deleted' : 'Disconnected', REFRESH);
  if (!asking) return <Button variant="outline" className="min-h-11" onClick={() => setAsking(true)}>Disconnect PlayerData</Button>;
  return (
    <Panel title="Disconnect PlayerData?">
      <p className="mb-4 max-w-xl text-sm">Nothing more comes in, and both sign-ins and the list of names are deleted. What should happen to the numbers already in Origin?</p>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" onClick={() => setAsking(false)}>Stay connected</Button>
        <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => end(false)}>Disconnect and keep them</Button>
        <Button variant="outline" className="min-h-11 text-destructive" disabled={saving} onClick={() => end(true)}>Disconnect and delete them</Button>
      </div>
    </Panel>
  );
}

function Connected({ club, now }: { club: string; now: Connection }) {
  const { save, saving } = useSave();
  const [open, setOpen] = useState<'people' | 'teams' | null>(null);
  const mine = now.signins.find((signin) => signin.mine);
  const working = now.signins.some((signin) => signin.state === 'working');
  const mayList = mine?.state === 'working';
  const linking = open === 'teams' || (mayList && now.links.length === 0);
  const name = (team: string) => now.teams.find((entry) => entry.id === team)?.name ?? 'A team no longer here';
  return (
    <>
      <Panel title={working ? 'Working' : 'Not working yet'}>
        <p className="max-w-xl text-sm text-muted-foreground">
          {!now.numbersOn ? 'The club has switched tracker numbers off, so nothing comes in.' : working ? (now.links.length === 0 ? 'Signed in. Link the teams next.' : now.connection?.checkedAt ? `Last looked for sessions on ${new Date(now.connection.checkedAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Origin looks when a coach opens the team's numbers.` : "Origin looks for new sessions when a coach opens the team's numbers.") : now.signins.some((signin) => signin.state === 'stopped' || signin.state === 'left') ? 'Somebody needs to sign in to PlayerData again.' : 'Nobody has signed in to PlayerData yet.'}
        </p>
        {mine && mine.state !== 'working' ? <div className="mt-4 space-y-2"><Button className="min-h-11" disabled={saving} onClick={() => void save(() => signIn(club), 'Opening PlayerData', REFRESH)}>Sign in with PlayerData</Button><p className="text-xs text-muted-foreground">You sign in on PlayerData's own page. Origin never sees your password.</p></div> : null}
      </Panel>
      {linking ? <Panel title="Link your teams"><Teams club={club} now={now} onDone={() => setOpen(null)} /></Panel> : (
        <Panel title="Teams" {...(mayList ? { action: <Button variant="outline" className="min-h-11" onClick={() => setOpen('teams')}>Change</Button> } : {})}>
          {now.links.length === 0 ? <Empty>No teams linked yet. Whoever signs in to PlayerData does that next.</Empty> : (
            <ul className="divide-y divide-border">
              {now.links.map((link) => { const team = now.teams.find((entry) => entry.id === link.team); return <li key={link.id} className="py-3"><p className="font-medium">{name(link.team)}</p><p className="text-sm text-muted-foreground">{link.name} in PlayerData. {team && team.matched + team.toMatch > 0 ? `${team.matched} ${team.matched === 1 ? 'player' : 'players'} matched${team.toMatch ? `, ${team.toMatch} still to check` : ''}` : "Its coaches haven't matched players yet"}</p></li>; })}
            </ul>
          )}
        </Panel>
      )}
      {now.runs ? (
        <Panel title="Who signs in" {...(open === 'people' ? {} : { action: <Button variant="outline" className="min-h-11" onClick={() => setOpen('people')}>Change or ask again</Button> })}>
          {open === 'people' ? <WhoSignsIn club={club} now={now} onDone={() => setOpen(null)} /> : (
            <ul className="divide-y divide-border">
              {now.signins.map((signin) => <li key={signin.place} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="font-medium">{signin.name}</p><p className="text-sm text-muted-foreground">{signin.place === 'first' ? 'Signs in first' : 'Backup'}{signin.signedInAt ? `, since ${dayText(signin.signedInAt.slice(0, 10), true)}` : ''}</p></div><Tag tone={signin.state === 'working' ? 'good' : 'warn'}>{signinWords[signin.state]}</Tag></li>)}
            </ul>
          )}
        </Panel>
      ) : null}
      {now.log.length > 0 ? <Panel title="What's happened"><ul className="space-y-2 text-sm">{now.log.map((entry) => <li key={`${entry.at}${entry.what}`}><span className="text-muted-foreground">{dayText(entry.at.slice(0, 10), true)}:</span> {logWords[entry.what](entry.by)}</li>)}</ul></Panel> : null}
      {now.runs ? <Disconnect club={club} /> : null}
    </>
  );
}

/** One club's PlayerData, for whoever runs the club and the people it has asked to sign in. */
export function PlayerDataClub({ club }: { club: string }) {
  const ready = usePlayerDataReady(club);
  const read = useQuery({ queryKey: ['media', 'playerdata', club], queryFn: () => loadConnection(supabase, club), retry: 1 });
  return <Loaded read={read}>{(now) => <div className="space-y-5"><p className="text-[15px] text-muted-foreground">{now.club}</p>{isDemo(club) ? <p className="max-w-xl rounded-md bg-secondary p-3 text-sm text-secondary-foreground">{DEMO_NOTE}</p> : null}{now.connection ? <Connected club={club} now={now} /> : ready === false ? <Panel><Empty>Origin can't connect to PlayerData yet. Import the file from its website instead.</Empty></Panel> : now.numbersOn ? <Connect club={club} now={now} /> : <Panel><Empty>Switch tracker numbers on for the club first, under Video and numbers.</Empty></Panel>}</div>}</Loaded>;
}
