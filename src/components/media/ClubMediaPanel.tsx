import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Choice, Field, Loaded, Panel, useSave } from '@/components/academy/parts';
import { PlayerDataLink } from '@/components/media/PlayerDataLinks';
import { Toggle } from '@/components/media/Toggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { localDay } from '@/lib/academy/rules';
import { loadClubMedia, saveClubMedia, type ClubMedia } from '@/lib/media';
import { nationLabel, nationOf, nations } from '@/lib/nations';

function Form({ club, start }: { club: string; start: ClubMedia }) {
  const { save, saving } = useSave();
  const [next, setNext] = useState(start);
  const change = (part: Partial<ClubMedia>) => setNext((now) => ({ ...now, ...part }));
  const signed = !!next.signedOn && !!next.signedBy?.trim();
  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (next.nation) void save(() => saveClubMedia(supabase, club, { ...next, nation: next.nation! }), 'Club settings saved', ['media']); }}>
      <Panel title="Where the club plays">
        <Field id="nation" label="Nation" hint="Sets the heading limits, and the formats suggested for each age.">
          <Choice id="nation" value={next.nation ?? ''} onChange={(value) => change({ nation: nationOf(value) })} placeholder="Choose" options={nations.map((value) => ({ value, label: nationLabel[value] }))} />
        </Field>
      </Panel>
      <Panel title="Data protection assessment">
        <p className="mb-4 text-sm text-muted-foreground">Video and tracker numbers of players stay off until the club has a signed assessment that covers them.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="signed-by" label="Signed by"><Input id="signed-by" className="h-11" maxLength={120} value={next.signedBy ?? ''} onChange={(event) => change({ signedBy: event.target.value })} /></Field>
          <Field id="signed-on" label="Signed on"><Input id="signed-on" className="h-11" type="date" max={localDay()} value={next.signedOn ?? ''} onChange={(event) => change({ signedOn: event.target.value || null })} /></Field>
        </div>
      </Panel>
      <Panel title="What teams can use">
        <div className="divide-y divide-border">
          <Toggle id="video-on" label="Match video and team clips" detail="Coaches add links to film that stays on Veo, Hudl or wherever it already is." checked={next.videoOn} disabled={!signed && !next.videoOn} onChange={(videoOn) => change({ videoOn })} />
          <Toggle id="numbers-on" label="Tracker numbers" detail="Coaches import the summary file from GPS vests. No heart rate or sleep." checked={next.numbersOn} disabled={!signed && !next.numbersOn} onChange={(numbersOn) => change({ numbersOn, ...(numbersOn ? {} : { positionsOn: false }) })} />
          <Toggle id="positions-on" label="Heat maps" detail="Where each player spent a match, from PlayerData. Switch this on only once your assessment covers where players are on the pitch. Each family is asked separately. Turning it off deletes the heat maps held." checked={next.positionsOn} disabled={!next.numbersOn} onChange={(positionsOn) => change({ positionsOn })} />
          <Toggle id="full-on" label="Families can watch full matches" detail="Each team manager then decides for their own team. Off, families see clips only." checked={next.fullMatchesOk} disabled={!next.videoOn && !next.fullMatchesOk} onChange={(fullMatchesOk) => change({ fullMatchesOk })} />
        </div>
      </Panel>
      <Button type="submit" className="min-h-11" disabled={saving || !next.nation}>Save</Button>
    </form>
  );
}

export function ClubMediaPanel({ club }: { club: string }) {
  const read = useQuery({ queryKey: ['media', 'club', club], queryFn: () => loadClubMedia(supabase, club) });
  return <Loaded read={read}>{(start) => <div className="space-y-4"><Form key={club} club={club} start={start} /><PlayerDataLink club={club} numbersOn={start.numbersOn} /></div>}</Loaded>;
}
