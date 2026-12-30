import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AcademyShell, type AcademyContext } from '@/components/academy/AcademyShell';
import { Aftercare } from '@/components/academy/Aftercare';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, Sheet, Tag, useSave } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { nextSeason, planLabel, type SeasonPlan } from '@/lib/academy/care';
import { dayText, localDay } from '@/lib/academy/rules';
import { shownName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadAftercare, loadPathway, savePathway, startAftercare, type Pathway } from '@/services/academyCareService';
import { loadPlayers, type AcademyPlayer } from '@/services/academyService';

const plans = Object.keys(planLabel) as SeasonPlan[];

function DecisionSheet({ player, season, row, supported, onClose }: { player: AcademyPlayer; season: string; row: Pathway | undefined; supported: boolean; onClose: () => void }) {
  const { save, saving } = useSave();
  const name = shownName(player);
  const [plan, setPlan] = useState((row?.plan ?? 'deciding') as SeasonPlan);
  const [step, setStep] = useState(row?.next_step ?? '');
  const [tellBy, setTellBy] = useState(row?.tell_by ?? '');
  const [toldOn, setToldOn] = useState(row?.told_on ?? '');
  const [contact, setContact] = useState('');
  const [details, setDetails] = useState('');
  const [owner, setOwner] = useState('');
  const told = plan === 'deciding' ? '' : toldOn;
  const support = plan === 'leave' && !!told && !supported;
  const ready = !support || (contact.trim() && details.trim() && owner.trim());
  const keep = async () => {
    const ok = await save(async () => {
      // Support first: a player should never be recorded as told they are leaving with nobody looking after them.
      if (support) await startAftercare(player.id, told, contact, details, owner);
      await savePathway(player.id, season, !row, { plan, next_step: step.trim() || null, tell_by: tellBy || null, told_on: told || null });
    }, support ? 'Saved, and support has started' : 'Saved');
    if (ok) onClose();
  };
  return (
    <Sheet title={`${name}, ${season}`} detail="Only you and the academy administrator see this. Tell the family in person, never through the app." onClose={onClose}>
      <Field id="d-plan" label="Plan"><Choice id="d-plan" value={plan} onChange={(value) => setPlan(value as SeasonPlan)} options={plans.map((value) => ({ value, label: planLabel[value] }))} /></Field>
      <Field id="d-step" label="What they need before then"><Textarea id="d-step" rows={3} maxLength={500} value={step} onChange={(event) => setStep(event.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="d-by" label="Tell the family by"><Input id="d-by" type="date" className="h-11 text-base" value={tellBy} onChange={(event) => setTellBy(event.target.value)} /></Field>
        {plan === 'deciding' ? null : <Field id="d-told" label="Told on"><Input id="d-told" type="date" className="h-11 text-base" max={localDay()} value={toldOn} onChange={(event) => setToldOn(event.target.value)} /></Field>}
      </div>
      {support ? (
        <div className="space-y-3 rounded-lg bg-secondary p-3">
          <p className="text-sm font-semibold">Support after leaving</p>
          <p className="text-sm text-muted-foreground">Someone keeps in touch for three years. Agree these details with the family.</p>
          <Field id="d-contact" label="Who to contact"><Input id="d-contact" className="h-11 text-base" maxLength={120} value={contact} onChange={(event) => setContact(event.target.value)} /></Field>
          <Field id="d-details" label="Phone or email"><Input id="d-details" className="h-11 text-base" maxLength={200} value={details} onChange={(event) => setDetails(event.target.value)} /></Field>
          <Field id="d-owner" label="Who at the club keeps in touch"><Input id="d-owner" className="h-11 text-base" maxLength={120} value={owner} onChange={(event) => setOwner(event.target.value)} /></Field>
        </div>
      ) : null}
      <Button className="min-h-11 w-full" disabled={saving || !ready} onClick={() => void keep()}>{saving ? 'Saving…' : support ? 'Save and start support' : 'Save'}</Button>
    </Sheet>
  );
}

function SeasonBody({ academy }: AcademyContext) {
  const today = localDay();
  const season = nextSeason(today);
  const [open, setOpen] = useState<string | null>(null);
  const read = useQuery({
    queryKey: ['academy', academy.id, 'season', season],
    queryFn: async () => {
      const players = await loadPlayers(academy.id);
      const [rows, aftercare] = await Promise.all([loadPathway(players.map((player) => player.id), season), loadAftercare(academy.id)]);
      return { players, rows, supported: new Set(aftercare.people.map((person) => person.player_id)) };
    },
  });
  return (
    <>
      <Loaded read={read}>
        {({ players, rows, supported }) => {
          const byPlayer = new Map(rows.map((row) => [row.player_id, row]));
          const undecided = players.filter((player) => (byPlayer.get(player.id)?.plan ?? 'deciding') === 'deciding').length;
          const teams = [...new Map(players.map((player) => [player.team_id, player.teamName]))];
          const chosen = players.find((player) => player.id === open);
          return (
            <>
              <PageTitle title={`Season ${season}`} detail={players.length === 0 ? undefined : undecided === 0 ? 'Every player has a decision.' : `${undecided} of ${players.length} players still to decide`} />
              {players.length === 0 ? <Panel><Empty>No players are in your squads yet.</Empty></Panel> : null}
              {teams.map(([teamId, teamName]) => (
                <Panel key={teamId} title={teamName}>
                  <ul className="divide-y divide-border">
                    {players.filter((player) => player.team_id === teamId).map((player) => {
                      const row = byPlayer.get(player.id);
                      const plan = (row?.plan ?? 'deciding') as SeasonPlan;
                      const late = !row?.told_on && !!row?.tell_by && row.tell_by < today;
                      return (
                        <li key={player.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                          <span className="min-w-0 flex-1 basis-44"><Link to={`/academy/${academy.id}/players/${player.id}`} className="font-semibold underline-offset-4 hover:underline">{shownName(player)}</Link>{row?.next_step ? <span className="block text-muted-foreground">{row.next_step}</span> : null}</span>
                          <Tag tone={plan === 'deciding' ? 'plain' : plan === 'leave' ? 'warn' : 'good'}>{planLabel[plan]}</Tag>
                          <span className={late ? 'font-medium text-destructive' : 'text-muted-foreground'}>{row?.told_on ? `Told ${dayText(row.told_on)}` : row?.tell_by ? `${late ? 'Should have been told' : 'Tell'} by ${dayText(row.tell_by)}` : ''}</span>
                          <Button variant="outline" size="sm" className="min-h-11" aria-label={`Decide for ${shownName(player)}`} onClick={() => setOpen(player.id)}>{row ? 'Change' : 'Decide'}</Button>
                        </li>
                      );
                    })}
                  </ul>
                </Panel>
              ))}
              {chosen ? <DecisionSheet player={chosen} season={season} row={byPlayer.get(chosen.id)} supported={supported.has(chosen.id)} onClose={() => setOpen(null)} /> : null}
            </>
          );
        }}
      </Loaded>
      <Aftercare academyId={academy.id} />
    </>
  );
}

export default function Season() {
  return <AcademyShell area="season">{(context) => <SeasonBody {...context} />}</AcademyShell>;
}
