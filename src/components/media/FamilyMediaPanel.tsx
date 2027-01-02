import { useState } from 'react';
import { Empty, Panel, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { supabase } from '@/integrations/supabase/client';
import { dayText } from '@/lib/academy/rules';
import { answerPermission, askedOf, familyMeasures, NUMBERS_NOTE, permissionWords, startText, usualFor, VIDEO_NOTE, type ChildMedia, type PermissionKind } from '@/lib/media';
import { describedPath } from '@/lib/described';
import { Link } from '@/lib/router-compat';
import { shownName } from '@/lib/playerNames';

/** One yes or no from a family. The joining form asks with it too. */
export function Permission({ child, kind, state, mine, refresh = ['media'] }: { child: Pick<ChildMedia, 'player' | 'name' | 'self' | 'adult'>; kind: PermissionKind; state: 'yes' | 'no' | 'waiting'; mine: boolean | null; refresh?: string[] }) {
  const { save, saving } = useSave();
  const [asked, setAsked] = useState(false);
  const own = child.self;
  const name = shownName({ id: child.player, name: child.name });
  const theirs = child.adult && !own;
  const answer = (agrees: boolean) => save(() => answerPermission(supabase, child.player, kind, agrees, asked), agrees ? 'Saved: yes' : 'Saved: no', refresh).then((saved) => { if (saved) setAsked(false); });
  const { title, detail, no } = permissionWords[kind];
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

function NumbersList({ player, numbers }: { player: string; numbers: ChildMedia['numbers'] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="divide-y divide-border">
        {(all ? numbers : numbers.slice(0, 3)).map((session) => (
          <li key={session.id} className="py-4">
            <p className="font-medium">{session.label}</p>
            <p className="text-sm text-muted-foreground">{dayText(session.day)}{session.minutes ? `, ${Math.round(session.minutes)} minutes` : ''}</p>
            <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {familyMeasures.map(({ measure, label, text }) => {
                const value = session[measure];
                if (value === null || value === undefined) return null;
                const usual = usualFor(session, measure, numbers);
                return (
                  <div key={measure}>
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-lg font-semibold tabular-nums">{text(value)}</dd>
                    {usual ? <dd className="text-xs text-muted-foreground">{usual.words}, {text(Math.round(usual.from * 10) / 10)} to {text(Math.round(usual.to * 10) / 10)}</dd> : null}
                  </div>
                );
              })}
            </dl>
            <Button asChild variant="outline" className="mt-3 min-h-11"><Link to={describedPath('mine', `${session.id}:${player}`)} aria-label={`Open ${session.label}, ${dayText(session.day)}`}>Open</Link></Button>
          </li>
        ))}
      </ul>
      {!all && numbers.length > 3 ? <Button variant="outline" className="mt-3 min-h-11" onClick={() => setAll(true)}>Show all {numbers.length}</Button> : null}
      <p className="mt-4 max-w-xl text-xs text-muted-foreground">{NUMBERS_NOTE}</p>
    </>
  );
}

function Child({ child }: { child: ChildMedia }) {
  const name = shownName({ id: child.player, name: child.name });
  return (
    <div className="space-y-4">
      <Panel title={`${name}, ${child.team}`}>
        <ul className="divide-y divide-border">
          {askedOf(child).map((permission) => <Permission key={permission.kind} child={child} {...permission} />)}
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
              <p className="mt-4 max-w-xl text-xs text-muted-foreground">{VIDEO_NOTE}</p>
            </>
          )}
        </Panel>
      ) : null}
      {child.numbersOn ? <Panel title="Tracker numbers">{child.numbers.length === 0 ? <Empty>Nothing has been shared yet.</Empty> : <NumbersList player={child.player} numbers={child.numbers} />}</Panel> : null}
    </div>
  );
}

export function FamilyMediaPanel({ family }: { family: ChildMedia[] }) {
  return <div className="space-y-8"><p className="max-w-xl text-sm text-muted-foreground">Yes or no is up to your family, and you can change it whenever you like. It never affects who gets picked.</p>{family.map((child) => <Child key={child.player} child={child} />)}</div>;
}
