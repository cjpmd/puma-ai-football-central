import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { useSquad } from '@/components/academy/squad';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { helpedLabel, mindSkill, mindSkills, type Helped, type MindSkill } from '@/lib/academy/growing';
import { addDays, dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { endMindSkill, loadMind, setMindSkill } from '@/services/academyGrowingService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

function SkillSheet({ player, onClose }: { player: AcademyPlayer; onClose: () => void }) {
  const { save, saving } = useSave();
  const [skill, setSkill] = useState<MindSkill>('goal');
  const [practice, setPractice] = useState(mindSkill.goal.practice);
  const pick = (next: MindSkill) => {
    // Keeps words somebody has already changed.
    if (practice === mindSkill[skill].practice || !practice.trim()) setPractice(mindSkill[next].practice);
    setSkill(next);
  };
  return (
    <Sheet title={`A mind skill for ${shownName(player)}`} detail="The player and family see it. One at a time, for a few weeks, works better than several." onClose={onClose}>
      <Field id="m-skill" label="Skill"><Choice id="m-skill" value={skill} onChange={(value) => pick(value as MindSkill)} options={mindSkills.map((value) => ({ value, label: mindSkill[value].label }))} /></Field>
      <Field id="m-practice" label="What to practise" hint="Put it in words this player would use"><Textarea id="m-practice" rows={4} maxLength={500} value={practice} onChange={(event) => setPractice(event.target.value)} /></Field>
      <Button className="min-h-11 w-full" disabled={saving || !practice.trim()} onClick={() => void save(() => setMindSkill(player.id, skill, practice), 'Skill set').then((ok) => ok && onClose())}>{saving ? 'Saving…' : 'Set it'}</Button>
    </Sheet>
  );
}

function MindView({ players, rows }: { players: AcademyPlayer[]; rows: Awaited<ReturnType<typeof loadMind>> }) {
  const { save, saving } = useSave();
  const { squad, picker } = useSquad(players);
  const [setting, setSetting] = useState<AcademyPlayer | null>(null);
  const recent = addDays(localDay(), -13);
  return (
    <>
      <PageTitle title="Mind skills" detail="Practised like any other skill. If a player is struggling, speak to the wellbeing officer instead of setting one." action={picker} />
      <Panel>
        <ul className="divide-y divide-border">
          {squad.map((player) => {
            const theirs = rows.filter((row) => row.player_id === player.id);
            const now = theirs.find((row) => !row.ended_at);
            const before = theirs.filter((row) => row.ended_at);
            const tries = (now?.academy_mind_tries ?? []).filter((row) => row.day >= recent).sort((a, b) => b.day.localeCompare(a.day));
            return (
              <li key={player.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <span className="min-w-0 flex-1 basis-64">
                  <span className="font-semibold">{shownName(player)}</span>
                  {now ? <><span className="block">{mindSkill[now.skill as MindSkill].label}: {now.practice}</span><span className="block text-muted-foreground">Since {dayText(now.created_at)}, set by {now.set_by_name}. {tries.length ? `Tried on ${tries.length} ${tries.length === 1 ? 'day' : 'days'} in two weeks, last time: ${helpedLabel[tries[0]!.helped as Helped].toLowerCase()}.` : 'Not tried in the last two weeks.'}</span></> : null}
                  {before.length ? <span className="block text-muted-foreground">Before: {[...new Set(before.map((row) => mindSkill[row.skill as MindSkill].label.toLowerCase()))].join(', ')}</span> : null}
                </span>
                {now ? <Button variant="outline" size="sm" className="min-h-11" disabled={saving} aria-label={`Finish ${shownName(player)}'s skill`} onClick={() => void save(() => endMindSkill(now.id), 'Finished')}>Finish it</Button> : <><Tag>Nothing set</Tag><Button size="sm" className="min-h-11" aria-label={`Set a skill for ${shownName(player)}`} onClick={() => setSetting(player)}>Set a skill</Button></>}
              </li>
            );
          })}
        </ul>
        {squad.length === 0 ? <Empty>No players in your squads yet.</Empty> : null}
      </Panel>
      {setting ? <SkillSheet player={setting} onClose={() => setSetting(null)} /> : null}
    </>
  );
}

function MindBody({ academy, access }: AcademyContext) {
  const read = useQuery({
    queryKey: ['academy', academy.id, 'mind'],
    enabled: academy.mind_enabled,
    queryFn: async () => {
      const players = await loadPlayers(academy.id);
      return { players, rows: await loadMind(players.map((player) => player.id)) };
    },
  });
  if (!academy.mind_enabled) return <><PageTitle title="Mind skills" /><Panel><Empty>{access.head ? 'Switched off. Turn it on in Settings, once the data protection assessment covers it.' : "The academy hasn't switched this on yet."}</Empty></Panel></>;
  return <Loaded read={read}>{(data) => <MindView {...data} />}</Loaded>;
}

export default function Mind() {
  return <AcademyShell area="mind">{(context) => <MindBody {...context} />}</AcademyShell>;
}
