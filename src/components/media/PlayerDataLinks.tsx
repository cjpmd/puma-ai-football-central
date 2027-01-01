import { Panel } from '@/components/academy/parts';
import { Button } from '@/components/ui/button';
import { useMySignins, usePlayerDataReady } from '@/hooks/usePlayerData';
import { Link } from '@/lib/router-compat';

/** The way in for somebody the club has asked to sign in, who may not run it. */
export function AskedToSignIn() {
  const ready = usePlayerDataReady();
  const waiting = useMySignins(ready).filter((club) => club.waiting);
  return waiting.map((club) => (
    <Panel key={club.id} title="Connect PlayerData">
      <p className="mb-4 max-w-xl text-sm">{club.name} has asked you to sign in to PlayerData, so that sessions can come into Origin. You do it on PlayerData's own page, and Origin never sees your password.</p>
      <Button asChild className="min-h-11"><Link to={`/playerdata?club=${club.id}`}>Open</Link></Button>
    </Panel>
  ));
}
/** The club's way in, beside its other tracker settings. */
export function PlayerDataLink({ club, numbersOn }: { club: string; numbersOn: boolean }) {
  if (!usePlayerDataReady()) return null;
  return (
    <Panel title="PlayerData">
      <p className="mb-4 max-w-xl text-sm text-muted-foreground">{numbersOn ? 'If the club uses PlayerData, new sessions can come in without anyone moving files. Coaches still check each one.' : 'If the club uses PlayerData, sessions can come in without files. Switch tracker numbers on and save first.'}</p>
      {numbersOn ? <Button asChild variant="outline" className="min-h-11"><Link to={`/playerdata?club=${club}`}>Open PlayerData</Link></Button> : null}
    </Panel>
  );
}
