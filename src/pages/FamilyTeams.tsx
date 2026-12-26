import { useState } from 'react';
import { Choice, Empty, Field, Loaded, PageTitle, Panel, useSave } from '@/components/academy/parts';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/AuthContext';
import { useFamily } from '@/hooks/useFamily';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import type { Family } from '@/lib/api-schemas/family';
import { changeFamily, type FamilyChange } from '@/services/familyService';

function Teams({ family }: { family: Family }) {
  const { save, saving } = useSave();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const change = (what: FamilyChange, done: string) => save(() => changeFamily(what), done, ['family']);
  const teamOf = (playerId: string) => family.teams.find((team) => team.id === family.players.find((entry) => entry.id === playerId)?.teamId)?.name ?? 'Another team';
  const options = family.players.map(({ id, name }) => ({ value: id, label: `${name}, ${teamOf(id)}` }));
  return (
    <div className="space-y-4">
      {family.children.filter((entry) => entry.playerIds.length > 1).map(({ id, name, playerIds, shares, mayChange }) => (
        <Panel key={id} title={name}>
          <ul className="divide-y divide-border">
            {playerIds.map((playerId) => (
              <li key={playerId} className="flex min-h-12 items-center justify-between gap-3 py-2">
                <span>{teamOf(playerId)}</span>
                {mayChange ? <Button variant="outline" className="min-h-11" disabled={saving} aria-label={`Separate ${teamOf(playerId)}`} onClick={() => confirm(`Show ${name} in ${teamOf(playerId)} as a separate player again?`) && void change({ kind: 'separate', playerId }, 'Separated')}>Separate</Button> : null}
              </li>
            ))}
          </ul>
          {mayChange ? (
            <div className="mt-4 flex items-start justify-between gap-4 border-t border-border pt-4">
              <div>
                <label htmlFor={`share-${id}`} className="font-medium">Let their teams see the total</label>
                <p className="mt-1 max-w-xl text-sm text-muted-foreground">The academy counts matches for every team, with minutes and positions. Coaches also see if they've done heading practice elsewhere that week. No notes, health or school information is shared. Don't log those matches again under Practice.</p>
              </div>
              <Switch id={`share-${id}`} checked={shares} disabled={saving} onCheckedChange={(share) => void change({ kind: 'share', playerId: playerIds[0]!, share }, share ? 'Their teams can see the total' : 'Sharing is off')} />
            </div>
          ) : <p className="mt-3 text-sm text-muted-foreground">{shares ? 'Their teams can see the total minutes.' : "Their teams don't see each other's minutes."}</p>}
        </Panel>
      ))}
      {family.players.length > 1 ? (
        <Panel title="Put two together">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="first" label="This player"><Choice id="first" value={first} onChange={setFirst} options={options} placeholder="Choose" /></Field>
            <Field id="second" label="is the same child as"><Choice id="second" value={second} onChange={setSecond} options={options.filter((option) => option.value !== first)} placeholder="Choose" /></Field>
          </div>
          <Button className="mt-4 min-h-11" disabled={saving || !first || !second || first === second} onClick={() => void change({ kind: 'join', first, second }, 'They now show as one child').then((done) => { if (done) { setFirst(''); setSecond(''); } })}>Same child</Button>
        </Panel>
      ) : <Panel><Empty>When a child joins another team, link them with that team's code and they'll appear here.</Empty></Panel>}
    </div>
  );
}

/** Which player records are the same child, and what that child's teams may count. */
export default function FamilyTeams() {
  const { connectedPlayers } = useAuth();
  const read = useFamily();
  const isMobile = useMobileDetection();
  const body = (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageTitle title="Children and teams" detail="A child who plays for more than one team can show as one child here. Each team keeps its own records, and can't read the other's." />
        {connectedPlayers?.length ? <Loaded read={read}>{(family) => <Teams family={family} />}</Loaded> : <Panel><Empty>No children are linked to your account yet.</Empty></Panel>}
      </div>
  );
  return isMobile ? <MobileLayout headerTitle="Children and teams">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
