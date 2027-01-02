import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Empty, Field, Loaded, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { ImportTracker } from '@/components/media/ImportTracker';
import { NewSessions } from '@/components/media/NewSessions';
import { Toggle } from '@/components/media/Toggle';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Link } from '@/lib/router-compat';
import { describedPath } from '@/lib/described';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { keepVideo, kilometres, loadTeamMedia, readStart, removeSession, removeVideo, saveSharing, saveVideo, shareSession, startText, type MatchVideo, type PermissionState, type TeamMedia, type VideoDraft } from '@/lib/media';
import { otherTeamWords, type Nation } from '@/lib/nations';
import { shownName } from '@/lib/playerNames';
import { supplierLabel } from '@/lib/tracker-file';

interface Here { team: string; media: TeamMedia; nation: Nation | null }

function VideoSheet({ team, media, nation, video, onClose }: Here & { video: MatchVideo | null; onClose: () => void }) {
  const { save, saving } = useSave();
  const [next, setNext] = useState<VideoDraft>(video ?? { eventId: null, kind: 'clip', title: '', url: '', startsAt: null, told: false, families: false });
  const [start, setStart] = useState(video?.startsAt ? startText(video.startsAt) : '');
  const change = (part: Partial<VideoDraft>) => setNext((now) => ({ ...now, ...part }));
  const startsAt = readStart(start);
  const refused = media.players.filter((player) => player.filming === 'no');
  const [looked, setLooked] = useState(refused.length === 0);
  const canShare = media.shares || (video?.families ?? false);
  return (
    <Sheet title={video ? 'Change video' : 'Add video'} detail="Paste the link from Veo, Hudl or wherever the film is. Origin doesn't copy it." onClose={onClose}>
      <Field id="kind" label="What is it?"><Choice id="kind" value={next.kind} onChange={(kind) => change({ kind: kind as MatchVideo['kind'] })} options={[{ value: 'clip', label: 'A clip for the team' }, { value: 'match', label: 'A full match' }]} /></Field>
      <Field id="video-event" label="Match or session"><Choice id="video-event" value={next.eventId ?? ''} onChange={(eventId) => { const found = media.events.find((entry) => entry.id === eventId); change({ eventId: eventId || null, ...(found && !next.title ? { title: `${found.match ? 'v ' : ''}${found.title}` } : {}) }); }} placeholder="Not linked to one" options={media.events.map((entry) => ({ value: entry.id, label: `${dayText(entry.day)}: ${entry.match ? 'v ' : ''}${entry.title}` }))} /></Field>
      <Field id="title" label="Title" hint="Families may read this. Leave players' names out."><Input id="title" className="h-11" maxLength={160} value={next.title} onChange={(event) => change({ title: event.target.value })} /></Field>
      <Field id="url" label="Link" hint="Keep the recording private on Veo or Hudl and add families to the team there. A public link can be watched by anyone who gets hold of it."><Input id="url" className="h-11" type="url" inputMode="url" placeholder="https://" maxLength={500} value={next.url} onChange={(event) => change({ url: event.target.value })} /></Field>
      <Field id="start" label="Starts at" hint="Like 12:30. Shown beside the link; it doesn't move the video."><Input id="start" className="h-11" value={start} onChange={(event) => setStart(event.target.value)} aria-invalid={startsAt === undefined} /></Field>
      <div className="space-y-3">
        <label htmlFor="told" className="flex min-h-11 items-start gap-3 text-sm"><Checkbox id="told" className="mt-0.5" checked={next.told} onCheckedChange={(on) => change({ told: on === true })} /><span>The other team has agreed to filming, or no other team is in it<span className="mt-1 block text-muted-foreground">{otherTeamWords(nation)}</span></span></label>
        {refused.length > 0 ? <label htmlFor="looked" className="flex min-h-11 items-start gap-3 text-sm"><Checkbox id="looked" className="mt-0.5" checked={looked} onCheckedChange={(on) => setLooked(on === true)} /><span>I've checked that nobody who isn't to be filmed is in it<span className="mt-1 block text-muted-foreground">{refused.map((player) => shownName({ ...player, teamId: team })).join(', ')}</span></span></label> : null}
      </div>
      <Toggle id="families" label="Show it to families" detail={canShare ? (next.kind === 'match' && !(media.fullMatchesOk && media.sharing.fullMatches) ? "Full matches aren't open to families, so they won't see it yet." : 'Every family in the squad.') : 'Only the team manager can share.'} checked={next.families} disabled={!canShare} onChange={(families) => change({ families })} />
      <Button className="min-h-11 w-full" disabled={saving || !next.title.trim() || !next.url.trim() || startsAt === undefined || !looked || (next.kind === 'match' && !next.told)} onClick={() => void save(() => saveVideo(supabase, team, video?.id ?? null, { ...next, startsAt: startsAt ?? null }), 'Video saved', ['media']).then((saved) => saved && onClose())}>Save</Button>
    </Sheet>
  );
}

function Videos(here: Here) {
  const { media } = here;
  const { save, saving } = useSave();
  const [open, setOpen] = useState<MatchVideo | 'new' | null>(null);
  if (!media.videoOn) return <Panel><Empty>The club hasn't switched video on. A club administrator can, once its data protection assessment is signed.</Empty></Panel>;
  const soon = addDays(localDay(), 45);
  return (
    <Panel title="Match video and clips" {...(media.adds ? { action: <Button className="min-h-11" onClick={() => setOpen('new')}>Add video</Button> } : {})}>
      {media.videos.length === 0 ? <Empty>No video yet.</Empty> : (
        <ul className="divide-y divide-border">
          {media.videos.map((video) => (
            <li key={video.id} className="space-y-2 py-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-medium">{video.title}</p><p className="text-sm text-muted-foreground">{video.kind === 'match' ? 'Full match' : 'Team clip'}{video.startsAt ? `, from ${startText(video.startsAt)}` : ''}. Added by {video.addedBy}. Kept until {dayText(video.keepUntil, true)}</p></div>
                {video.needsCheck ? <Tag tone="warn">Check who is in it</Tag> : video.families ? <Tag tone="good">Families can see it</Tag> : <Tag>Staff only</Tag>}
              </div>
              {video.needsCheck ? <p className="max-w-xl text-sm">A player has since said no to being filmed. If they're in this, delete it here and on Veo or Hudl. If not, open Change and save it again.</p> : null}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" className="min-h-11"><a href={video.url} target="_blank" rel="noopener noreferrer" aria-label={`Watch ${video.title}`}>Watch</a></Button>
                {media.adds ? (
                  <>
                    <Button variant="outline" className="min-h-11" aria-label={`Change ${video.title}`} onClick={() => setOpen(video)}>Change</Button>
                    {video.keepUntil < soon ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => keepVideo(supabase, video.id), 'Kept for another year', ['media'])}>Keep another year</Button> : null}
                    <Button variant="outline" className="min-h-11" disabled={saving} aria-label={`Delete ${video.title}`} onClick={() => confirm('Delete this link? The film itself stays on Veo or Hudl until you delete it there.') && void save(() => removeVideo(supabase, video.id), 'Link deleted', ['media'])}>Delete</Button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {open ? <VideoSheet {...here} video={open === 'new' ? null : open} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}

function NumbersTab({ team, media }: Here) {
  const { save, saving } = useSave();
  const [adding, setAdding] = useState(false);
  const names = new Map(media.players.map((player) => [player.id, shownName({ ...player, teamId: team })]));
  if (!media.numbersOn) return <Panel><Empty>The club hasn't switched tracker numbers on. A club administrator can, once its data protection assessment is signed.</Empty></Panel>;
  const cell = (value: number | null | undefined, text: (value: number) => string = String) => (value === null || value === undefined ? '' : text(value));
  return (
    <Panel title="Tracker numbers" action={<div className="flex flex-wrap gap-2">{media.sessions[0] ? <Button asChild variant="outline" className="min-h-11"><Link to={describedPath('week', `${team}:${media.sessions[0].day}`)}>The team's week</Link></Button> : null}{media.adds ? <Button variant="outline" className="min-h-11" onClick={() => setAdding(true)}>Import a file</Button> : null}</div>}>
      {media.sessions.length === 0 ? <Empty>Nothing imported yet.</Empty> : (
        <ul className="space-y-6">
          {media.sessions.map((session) => (
            <li key={session.id} className="space-y-3 border-b border-border pb-6 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h3 className="font-medium">{session.label}</h3><p className="text-sm text-muted-foreground">{dayText(session.day, true)}, {supplierLabel[session.supplier]}. Imported by {session.importedBy}</p></div>
                {session.sharedAt ? <Tag tone="good">Shared with families</Tag> : <Tag tone="warn">Not shared</Tag>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-2 pr-4 font-medium">Player</th>{['Minutes', 'Distance', 'High speed', 'Sprint', 'Sprints', 'Top km/h'].map((title) => <th key={title} scope="col" className="px-2 py-2 text-right font-medium">{title}</th>)}</tr></thead>
                  <tbody>
                    {[...session.rows].sort((a, b) => (names.get(a.player) ?? '').localeCompare(names.get(b.player) ?? '')).map((row) => (
                      <tr key={row.player} className="border-t border-border tabular-nums"><th scope="row" className="py-2 pr-4 text-left font-normal">{names.get(row.player) ?? 'Former player'}</th><td className="px-2 text-right">{cell(row.minutes, (value) => String(Math.round(value)))}</td><td className="px-2 text-right">{cell(row.distance, kilometres)}</td><td className="px-2 text-right">{cell(row.highSpeed, kilometres)}</td><td className="px-2 text-right">{cell(row.sprintDistance, kilometres)}</td><td className="px-2 text-right">{cell(row.sprints)}</td><td className="px-2 text-right">{cell(row.topSpeed, (value) => value.toFixed(1))}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild className="min-h-11"><Link to={describedPath('report', session.id)} aria-label={`Open the report for ${session.label}, ${dayText(session.day)}`}>Open the report</Link></Button>
                {media.shares ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => void save(() => shareSession(supabase, session.id, !session.sharedAt), session.sharedAt ? 'Families can no longer see it' : 'Shared. Each family sees their own player only.', ['media'])}>{session.sharedAt ? 'Stop sharing' : 'Ready to share'}</Button> : null}
                {media.adds ? <Button variant="outline" className="min-h-11" disabled={saving} onClick={() => confirm(`Delete the numbers for ${session.label}?`) && void save(() => removeSession(supabase, session.id), 'Deleted', ['media'])}>Delete</Button> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 max-w-xl text-xs text-muted-foreground">Suppliers count sprints and high speed differently, so don't compare one make with another. These say how much was done. They don't say who should play.</p>
      {adding ? <ImportTracker team={team} media={media} onClose={() => setAdding(false)} /> : null}
    </Panel>
  );
}

function Permissions({ team, media }: Here) {
  const tag = (state: PermissionState, no: string) => (state === 'yes' ? <Tag tone="good">Yes</Tag> : state === 'no' ? <Tag tone="bad">{no}</Tag> : <Tag tone="warn">Waiting</Tag>);
  return (
    <Panel title="Permission">
      <p className="mb-3 max-w-xl text-sm text-muted-foreground">Families answer in Origin, under Video and numbers. You see the answer, never who gave it or why. It must never affect who plays.</p>
      {media.players.length === 0 ? <Empty>No players yet.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted-foreground"><th scope="col" className="py-2 pr-4 font-medium">Player</th><th scope="col" className="px-2 py-2 font-medium">Filming</th><th scope="col" className="px-2 py-2 font-medium">Tracker</th>{media.positionsOn ? <th scope="col" className="px-2 py-2 font-medium">Heat maps</th> : null}<th scope="col" className="px-2 py-2 font-medium">Outside the club</th></tr></thead>
            <tbody>{media.players.map((player) => <tr key={player.id} className="border-t border-border"><th scope="row" className="py-2 pr-4 text-left font-normal">{shownName({ ...player, teamId: team })}</th><td className="px-2">{tag(player.filming, "Don't film")}</td><td className="px-2">{player.tracker === 'yes' && !player.mayTrack ? <Tag>Off under 8</Tag> : tag(player.tracker, 'No tracker')}</td>{media.positionsOn ? <td className="px-2">{tag(player.position, 'No heat maps')}</td> : null}<td className="px-2">{player.outside === 'yes' ? <Tag>Ask each time</Tag> : tag(player.outside, 'No')}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function SharingTab({ team, media }: Here) {
  const { save, saving } = useSave();
  const [next, setNext] = useState(media.sharing);
  const set = (part: Partial<typeof next>) => setNext((now) => ({ ...now, ...part }));
  if (!media.manages) return <Panel><Empty>The team manager decides what families see.</Empty></Panel>;
  return (
    <div className="space-y-4">
      <Panel title="What families see">
        <Field id="who" label="Who can share with families?"><Choice id="who" value={next.who} onChange={(who) => set({ who: who as typeof next.who })} options={[{ value: 'manager', label: 'Only the team manager' }, { value: 'coaches', label: 'Any of the coaches' }]} /></Field>
        <div className="mt-4 divide-y divide-border">
          <Toggle id="s-clips" label="Team clips" detail="Clips you mark for families." checked={next.clips} onChange={(clips) => set({ clips })} />
          <Toggle id="s-full" label="Full matches" detail={media.fullMatchesOk ? 'Matches you mark for families.' : "The club hasn't allowed this."} checked={next.fullMatches} disabled={!media.fullMatchesOk && !next.fullMatches} onChange={(fullMatches) => set({ fullMatches })} />
          <Toggle id="s-distance" label="Distance" checked={next.distance} onChange={(distance) => set({ distance })} />
          <Toggle id="s-sprints" label="Sprints" checked={next.sprints} onChange={(sprints) => set({ sprints })} />
          <Toggle id="s-speed" label="Speed" detail="Top speed and high-speed distance. Never shown for under-13s." checked={next.speed} onChange={(speed) => set({ speed })} />
          {media.positionsOn ? <Toggle id="s-positions" label="Heat maps" detail="Each family sees their own player's only." checked={next.positions} onChange={(positions) => set({ positions })} /> : null}
          <Toggle id="s-eights" label="Trackers for under-8s" detail="Off to begin with. Check that the maker says its tracker suits their age." checked={next.underEights} onChange={(underEights) => set({ underEights })} />
        </div>
        <p className="mt-4 max-w-xl text-sm text-muted-foreground">A family only ever sees their own player's numbers, and only after they've been shared. A family's no always comes first.</p>
        <Button className="mt-4 min-h-11" disabled={saving} onClick={() => void save(() => saveSharing(supabase, team, next), 'Saved', ['media'])}>Save</Button>
      </Panel>
      {media.opened ? <Panel title="Staff who opened this in the last 60 days"><ul className="divide-y divide-border">{media.opened.map((entry) => <li key={`${entry.name}-${entry.day}`} className="flex justify-between gap-4 py-2 text-sm"><span>{entry.name}</span><span className="text-muted-foreground">last on {dayText(entry.day)}</span></li>)}</ul></Panel> : null}
    </div>
  );
}

export function TeamMediaPanel({ team, nation }: { team: string; nation: Nation | null }) {
  const read = useQuery({ queryKey: ['media', 'team', team], queryFn: () => loadTeamMedia(supabase, team) });
  return (
    <Loaded read={read}>
      {(media) => {
        const here = { team, media, nation };
        return (
          <Tabs defaultValue="video" className="space-y-4">
            <TabsList className="h-auto w-full flex-wrap justify-start">
              {[['video', 'Video'], ['numbers', 'Numbers'], ['permission', 'Permission'], ['sharing', 'What families see']].map(([value, label]) => <TabsTrigger key={value} value={value!} className="min-h-11">{label}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="video"><Videos {...here} /></TabsContent>
            <TabsContent value="numbers"><div className="space-y-4"><NewSessions team={team} media={media} /><NumbersTab {...here} /></div></TabsContent>
            <TabsContent value="permission"><Permissions {...here} /></TabsContent>
            <TabsContent value="sharing"><SharingTab {...here} /></TabsContent>
          </Tabs>
        );
      }}
    </Loaded>
  );
}
