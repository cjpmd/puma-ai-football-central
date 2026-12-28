import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useFamily } from '@/hooks/useFamily';
import type { Family } from '@/lib/api-schemas/family';
import { dayText, localDay } from '@/lib/academy/rules';
import { Link } from '@/lib/router-compat';
import { cn } from '@/lib/utils';
import { saveReply } from '@/services/familyService';
import { SameChild } from './SameChild';

type Event = Family['upcoming'][number];
type Reply = Event['replies'][number];

function Answer({ event, reply }: { event: Event; reply: Reply }) {
  const client = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const who = reply.playerId ? reply.name : 'You';
  const send = async (going: boolean) => {
    if (reply.going === going) return;
    setBusy(true);
    try {
      await saveReply(event.id, reply.playerId, going);
      client.setQueriesData<Family>({ queryKey: ['family'] }, (family) =>
        family && { ...family, upcoming: family.upcoming.map((entry) => (entry.id === event.id ? { ...entry, replies: entry.replies.map((old) => (old.key === reply.key ? { ...old, going } : old)) } : entry)) });
    } catch {
      toast({ title: "That reply wasn't saved", description: 'Check your connection and try again.', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="group" aria-label={`Reply for ${who}`} className="mt-3 flex flex-wrap items-center gap-2">
      <span className="min-w-20 text-sm font-medium">{who}</span>
      {[true, false].map((going) => (
        <Button key={String(going)} size="sm" className="min-h-11 flex-1 sm:flex-none" variant={reply.going === going ? 'default' : 'outline'} aria-pressed={reply.going === going} disabled={busy} onClick={() => void send(going)}>
          {going ? 'Going' : "Can't make it"}
        </Button>
      ))}
    </div>
  );
}

function EventLine({ event, team, note }: { event: Event; team: string | null; note: string | null }) {
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <Link to={`/calendar?eventId=${event.id}`} className="block rounded underline-offset-4 hover:underline">
        <span className="font-semibold">{event.isMatch ? `v ${event.title}` : event.title}</span>
      </Link>
      <p className="text-sm text-muted-foreground">{[dayText(event.date), event.startTime, team, event.place].filter(Boolean).join(' · ')}</p>
      {note ? <p className="mt-1 text-sm font-medium text-destructive">{note}</p> : null}
      {event.replies.map((reply) => <Answer key={reply.key} event={event} reply={reply} />)}
    </li>
  );
}

const card = 'rounded-xl bg-card p-4 text-card-foreground sm:p-6';

/** Every child together: what needs a reply, what their academy has waiting, and what is coming up. */
export function FamilyToday({ family }: { family: Family }) {
  const [child, setChild] = useState<string | null>(null);
  const [replies, setReplies] = useState(4);
  const [later, setLater] = useState(3);
  // An event answered just now keeps its place, so a wrong click can be put right where it was made.
  const [asked, setAsked] = useState<string[]>([]);
  const today = localDay();
  const chosenChild = family.children.find((entry) => entry.id === child) ?? null;
  const chosen = chosenChild?.playerIds ?? null;
  const isTheirs = (playerId: string | null) => !chosen || (playerId !== null && chosen.includes(playerId));
  const events = family.upcoming.filter((event) => event.date >= today && (!chosen || event.replies.some((reply) => isTheirs(reply.playerId))));
  const open = (event: Event) => event.replies.filter((reply) => reply.going === null && isTheirs(reply.playerId)).length;
  const waiting = events.filter((event) => open(event) > 0).map((event) => event.id).join(',');
  useEffect(() => {
    if (waiting) setAsked((before) => [...new Set([...before, ...waiting.split(',')])]);
  }, [waiting, child]);
  const first = events.filter((event) => asked.includes(event.id) || open(event) > 0);
  const rest = events.filter((event) => !first.includes(event));
  const missing = events.reduce((sum, event) => sum + open(event), 0);
  const children = family.players.filter((player) => isTheirs(player.id));
  const academy = children.reduce((sum, player) => sum + player.items.filter((item) => item.waiting).length, 0);
  const unread = children.filter((player) => player.academyFailed);
  const teamOf = (id: string) => (family.teams.length > 1 ? (family.teams.find((team) => team.id === id)?.name ?? null) : null);
  const noteOf = (id: string) => {
    const clash = family.clashes.find((entry) => entry.eventId === id);
    return clash ? `${family.children.find((entry) => entry.id === clash.childId)?.name ?? 'This player'} also has ${clash.other} at ${clash.at}` : null;
  };
  const words = [missing ? `${missing} ${missing === 1 ? 'reply' : 'replies'}` : null, academy ? `${academy} academy ${academy === 1 ? 'thing' : 'things'}` : null].filter(Boolean).join(' and ');
  return (
    <section aria-label="Your family" className="space-y-4">
      {family.children.length > 1 ? (
        <div role="group" aria-label="Whose week" className="flex flex-wrap gap-2">
          {[null, ...family.children].map((player) => (
            <Button key={player?.id ?? 'everyone'} variant={(player?.id ?? null) === (chosenChild?.id ?? null) ? 'default' : 'outline'} className="min-h-11 rounded-full" aria-pressed={(player?.id ?? null) === (chosenChild?.id ?? null)} onClick={() => { setChild(player?.id ?? null); setAsked([]); }}>
              {player?.name ?? 'Everyone'}
            </Button>
          ))}
        </div>
      ) : null}
      <SameChild family={family} />
      <div className={card}>
        <h2 className="text-lg font-semibold">{words ? `${words} waiting` : unread.length ? 'All replies in' : 'Nothing is waiting for you'}</h2>
        {unread.length ? <p className="mt-1 text-sm text-muted-foreground">{unread.map((player) => player.name).join(' and ')}: academy news couldn't be loaded. Refresh the page to try again.</p> : null}
        {first.length ? (
          <ul className="mt-4 divide-y divide-border">
            {first.slice(0, replies).map((event) => <EventLine key={event.id} event={event} team={event.squad ? `Called up to ${event.squad}` : teamOf(event.teamId)} note={noteOf(event.id)} />)}
          </ul>
        ) : null}
        {first.length > replies ? <Button variant="outline" className="mt-4 min-h-11" onClick={() => setReplies((now) => now + 10)}>Show more, {first.length - replies} left</Button> : null}
      </div>
      {children.filter((entry) => entry.academy).map(({ id, name, academy: place, items }) => (
        <div key={id} className={card}>
          {/* The operation has already put each name in the form the team chose. */}
          <h2 className="mb-2 text-lg font-semibold">{name}: {place}</h2>
          <ul className="divide-y divide-border">
            {[...items, null].map((item) => (
              <li key={item ? `${item.kind}${item.about ?? ''}` : 'plan'}>
                <Link to={`/child-progress?child=${id}&tab=academy`} className="flex min-h-12 items-center justify-between gap-3 py-2 hover:opacity-80">
                  <span>
                    <span className={cn('block', item && 'font-medium')}>{item?.title ?? 'Academy plan'}</span>
                    {item ? <span className="block text-sm text-muted-foreground">{item.detail}</span> : null}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className={card}>
        <h2 className="mb-4 text-lg font-semibold">Coming up</h2>
        {rest.length ? <ul className="divide-y divide-border">{rest.slice(0, later).map((event) => <EventLine key={event.id} event={event} team={event.squad ? `Called up to ${event.squad}` : teamOf(event.teamId)} note={noteOf(event.id)} />)}</ul> : <p className="text-sm text-muted-foreground">Matches and training appear here once you've replied.</p>}
        {rest.length > later ? <Button variant="outline" className="mt-4 min-h-11" onClick={() => setLater((now) => now + 10)}>Show more, {rest.length - later} left</Button> : null}
      </div>
      {family.players.length > 1 ? <Link to="/family-teams" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">One child in more than one team?</Link> : null}
    </section>
  );
}

/** The family's part of the dashboard, for people with linked players. Nothing for anyone else. */
export function FamilyDashboard() {
  const { data } = useFamily();
  return data?.players.length ? <FamilyToday family={data} /> : null;
}
