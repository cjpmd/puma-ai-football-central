import { useState } from 'react';
import { Empty, Panel, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { dayText } from '@/lib/academy/rules';
import { answerPermission, kilometres, startText, usualRange, type ChildMedia, type PermissionKind } from '@/lib/media';
import { shownName } from '@/lib/playerNames';
import type { Measure } from '@/lib/tracker-file';

const words: Record<PermissionKind, { title: string; detail: string; no: string }> = {
  filming: {
    title: 'Being filmed for coaching',
    detail: 'Matches and training may be filmed so coaches can help players learn. The film stays with the club and the families it chooses to share it with.',
    no: 'Coaches will see "don\'t film" and nothing else. Team videos your child could be in are hidden from families until staff have checked them.',
  },
  tracker: {
    title: 'Wearing a tracker',
    detail: "A small tracker in a vest or on a boot measures things like distance and sprints. Origin keeps the summary, never where your child was. It doesn't pick teams or predict injuries.",
    no: 'The numbers already held are deleted, and no more are added.',
  },
  outside: {
    title: 'Clips used outside the club',
    detail: 'On its website, on social media or sent to another club. Yes here only means the club may ask you each time.',
    no: 'The club will not ask.',
  },
};

function Permission({ child, kind, state, mine }: { child: ChildMedia; kind: PermissionKind; state: 'yes' | 'no' | 'waiting'; mine: boolean | null }) {
  const { save, saving } = useSave();
  const [asked, setAsked] = useState(false);
  const own = child.self;
  const name = shownName({ id: child.player, name: child.name });
  const theirs = child.adult && !own;
  const answer = (agrees: boolean) => save(() => answerPermission(supabase, child.player, kind, agrees, asked), agrees ? 'Saved: yes' : 'Saved: no', ['media']).then((saved) => { if (saved) setAsked(false); });
  const { title, detail, no } = words[kind];
  const id = `${kind}-${child.player}`;
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        {state === 'yes' ? <Tag tone="good">Yes</Tag> : state === 'no' ? <Tag>No</Tag> : <Tag tone="warn">{own && !child.adult && mine ? 'Needs a parent too' : theirs ? `Waiting for ${name}` : 'Not answered'}</Tag>}
      </div>
      <p className="max-w-xl text-sm text-muted-foreground">{detail}</p>
      {theirs ? <p className="text-sm">{name} is an adult, so only they can answer.</p> : null}
      {!theirs && state === 'no' && mine !== false ? <p className="text-sm">{own ? 'A parent or carer has said no.' : `Someone else who answers for ${name}, or ${name}, has said no. That stands until they change it.`}</p> : null}
      {!own && !theirs && mine !== true ? (
        <label htmlFor={id} className="flex min-h-11 items-center gap-3 text-sm"><Checkbox id={id} checked={asked} onCheckedChange={(on) => setAsked(on === true)} />I've asked {name}, and they're happy with this</label>
      ) : null}
      {theirs ? null : <div className="flex flex-wrap gap-2">
        {mine !== true ? <Button className="min-h-11" disabled={saving || (!own && !asked)} onClick={() => void answer(true)}>Yes</Button> : null}
        {mine !== false ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => (mine !== true || confirm(`Change this to no? ${no}`)) && void answer(false)}>{mine === true ? 'Change to no' : 'No'}</Button> : null}
      </div>}
    </li>
  );
}

const shown: { measure: Measure; label: string; text: (value: number) => string }[] = [
  { measure: 'distance', label: 'Distance', text: kilometres },
  { measure: 'sprints', label: 'Sprints', text: String },
  { measure: 'sprintDistance', label: 'Sprint distance', text: kilometres },
  { measure: 'highSpeed', label: 'High-speed distance', text: kilometres },
  { measure: 'topSpeed', label: 'Top speed', text: (value) => `${value.toFixed(1)} km/h` },
];

function NumbersList({ numbers }: { numbers: ChildMedia['numbers'] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="divide-y divide-border">
        {(all ? numbers : numbers.slice(0, 3)).map((session) => (
          <li key={session.id} className="py-4">
            <p className="font-medium">{session.label}</p>
            <p className="text-sm text-muted-foreground">{dayText(session.day)}{session.minutes ? `, ${Math.round(session.minutes)} minutes` : ''}</p>
            <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {shown.map(({ measure, label, text }) => {
                const value = session[measure];
                if (value === null || value === undefined) return null;
                const usual = usualRange(value, numbers.filter((other) => other.id !== session.id && other.supplier === session.supplier).map((other) => other[measure]).filter((other): other is number => typeof other === 'number'));
                return (
                  <div key={measure}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{text(value)}</dd>
                    {usual ? <dd className="text-xs text-muted-foreground">{usual.words}, {text(Math.round(usual.from * 10) / 10)} to {text(Math.round(usual.to * 10) / 10)}</dd> : null}
                  </div>
                );
              })}
            </dl>
          </li>
        ))}
      </ul>
      {!all && numbers.length > 3 ? <Button variant="outline" className="mt-3 min-h-11" onClick={() => setAll(true)}>Show all {numbers.length}</Button> : null}
      <p className="mt-4 max-w-xl text-xs text-muted-foreground">These show how much was done, not how well. A quiet number can come from the position played, the match or a shorter session. Trackers can be a little out.</p>
    </>
  );
}

function Child({ child }: { child: ChildMedia }) {
  const name = shownName({ id: child.player, name: child.name });
  return (
    <div className="space-y-4">
      <Panel title={`${name}, ${child.team}`}>
        <ul className="divide-y divide-border">
          {child.permissions.filter(({ kind, mine, state }) => (kind === 'tracker' ? child.numbersOn : child.videoOn) || mine !== null || state !== 'waiting').map((permission) => <Permission key={permission.kind} child={child} {...permission} />)}
        </ul>
        {!child.videoOn && !child.numbersOn ? <Empty>This club isn't using video or trackers in Origin.</Empty> : null}
      </Panel>
      {child.videoOn ? (
        <Panel title="Video">
          {child.videos.length === 0 ? <Empty>Nothing has been shared yet.</Empty> : (
            <>
              <ul className="divide-y divide-border">
                {child.videos.map((video) => (
                  <li key={video.id} className="flex items-center justify-between gap-4 py-3">
                    <span><span className="block font-medium">{video.title}</span><span className="block text-sm text-muted-foreground">{video.kind === 'match' ? 'Full match' : 'Team clip'}{video.startsAt ? `, from ${startText(video.startsAt)}` : ''}</span></span>
                    <Button asChild variant="outline" className="min-h-11"><a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${video.title}`}>Watch</a></Button>
                  </li>
                ))}
              </ul>
              <p className="mt-4 max-w-xl text-xs text-muted-foreground">You may need to join the club's team on Veo or Hudl to watch. Other people's children are in these: please don't post or send them on.</p>
            </>
          )}
        </Panel>
      ) : null}
      {child.numbersOn ? <Panel title="Tracker numbers">{child.numbers.length === 0 ? <Empty>Nothing has been shared yet.</Empty> : <NumbersList numbers={child.numbers} />}</Panel> : null}
    </div>
  );
}

export function FamilyMediaPanel({ family }: { family: ChildMedia[] }) {
  return <div className="space-y-8"><p className="max-w-xl text-sm text-muted-foreground">Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.</p>{family.map((child) => <Child key={child.player} child={child} />)}</div>;
}
