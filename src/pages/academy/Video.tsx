import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { ClipSheet } from '@/components/academy/ClipSheet';
import { Choice, Empty, Loaded, PageTitle, Panel, Tag, useSave } from '@/components/academy/parts';
import { useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { clipLink, clipTime, moments, momentsLabel, positionLabel, positions } from '@/lib/academy/growing';
import { dayText } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { removeClip } from '@/services/academyCareService';
import { loadAllClips, loadGoals } from '@/services/academyGrowingService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

interface Data {
  players: AcademyPlayer[];
  goals: Awaited<ReturnType<typeof loadGoals>>;
  clips: Awaited<ReturnType<typeof loadAllClips>>;
}
function VideoView({ data }: { data: Data }) {
  const { save, saving } = useSave();
  const { squad, picker } = useSquad(data.players);
  const [adding, setAdding] = useState(false);
  const [position, setPosition] = useState('');
  const [moment, setMoment] = useState('');
  const [state, setState] = useState('');
  const shown = data.clips.filter(
    (clip) =>
      squad.some((player) => player.id === clip.player_id) && (!position || clip.position === position) && (!moment || clip.moment === moment) &&
      (!state || (state === 'answered' ? !!clip.answer : !!clip.question && !clip.answer)),
  );
  return (
    <>
      <PageTitle title="Video" detail="Clips linked to players' goals. Ask a question and the player answers in the app." action={<Button className="min-h-11" disabled={squad.length === 0} onClick={() => setAdding(true)}>Add a clip</Button>} />
      <Panel>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {picker}
          <div><label htmlFor="v-pos" className="sr-only">Position</label><Choice id="v-pos" value={position} onChange={setPosition} placeholder="Every position" options={positions.map((value) => ({ value, label: positionLabel[value] }))} /></div>
          <div><label htmlFor="v-moment" className="sr-only">Moment</label><Choice id="v-moment" value={moment} onChange={setMoment} placeholder="Every moment" options={moments.map((value) => ({ value, label: momentsLabel[value] }))} /></div>
          <div><label htmlFor="v-state" className="sr-only">Answers</label><Choice id="v-state" value={state} onChange={setState} placeholder="Answered or not" options={[{ value: 'answered', label: 'Answered' }, { value: 'waiting', label: 'Waiting for an answer' }]} /></div>
        </div>
        {shown.length === 0 ? <Empty>{data.clips.length ? 'No clips match.' : 'No clips yet.'}</Empty> : (
          <ul className="divide-y divide-border">
            {shown.map((clip) => (
              <li key={clip.id} className="flex flex-wrap items-start gap-3 py-4 text-sm">
                <div className="min-w-0 flex-1 basis-72">
                  <p><span className="font-semibold">{shownName(data.players.find((player) => player.id === clip.player_id))}: </span><a className="font-medium underline underline-offset-4" href={clipLink(clip.url, clip.starts_at_seconds)} target="_blank" rel="noreferrer">{clip.title}</a>{clip.starts_at_seconds ? <span className="text-muted-foreground">, from {clipTime(clip.starts_at_seconds)}</span> : null}</p>
                  <p className="text-muted-foreground">{[clip.academy_goals.title, clip.position ? positionLabel[clip.position as keyof typeof positionLabel] : null, clip.moment ? momentsLabel[clip.moment as keyof typeof momentsLabel] : null, dayText(clip.created_at)].filter(Boolean).join(', ')}</p>
                  {clip.question ? <p className="mt-2">{clip.question}</p> : null}
                  {clip.answer ? <p className="mt-1 whitespace-pre-line rounded-lg bg-secondary p-3">{clip.answer}<span className="mt-1 block text-xs text-muted-foreground">{clip.answered_by_name}, {dayText(clip.answered_at)}</span></p> : null}
                </div>
                {clip.question && !clip.answer ? <Tag tone="warn">Waiting for an answer</Tag> : null}
                {clip.audience === 'staff' ? <Tag>Staff only</Tag> : null}
                <Button variant="ghost" size="sm" className="min-h-11" disabled={saving} aria-label={`Remove ${clip.title}`} onClick={() => void save(() => removeClip(clip.id), 'Clip removed')}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {adding ? <ClipSheet players={squad} player={squad.length === 1 ? squad[0]!.id : ''} goals={data.goals} onClose={() => setAdding(false)} /> : null}
    </>
  );
}

function VideoBody({ academy }: AcademyContext) {
  const read = useQuery({
    queryKey: ['academy', academy.id, 'video'],
    queryFn: async (): Promise<Data> => {
      const players = await loadPlayers(academy.id);
      const ids = players.map((player) => player.id);
      const [goals, clips] = await Promise.all([loadGoals(ids), loadAllClips(ids)]);
      return { players, goals, clips };
    },
  });
  return <Loaded read={read}>{(data) => <VideoView data={data} />}</Loaded>;
}

export default function Video() {
  return <AcademyShell area="video">{(context) => <VideoBody {...context} />}</AcademyShell>;
}
