import { Empty, Field, Choice, Loaded, PageTitle, Panel } from '@/components/academy/parts';
import { JoiningForm } from '@/components/family/JoiningForm';
import { useMyJoining } from '@/components/family/MyJoining';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { Button } from '@/components/ui/button';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { leftOf } from '@/lib/academy/joining';
import { wholeName } from '@/lib/playerNames';
import { Link, useSearchParams } from '@/lib/router-compat';

/** What an academy needs to know about a player, filled in by whoever answers for them and checked each season. */
export default function Joining() {
  const isMobile = useMobileDetection();
  const read = useMyJoining();
  const [params, setParams] = useSearchParams();
  const body = (
    <div className="mx-auto max-w-2xl space-y-5 pb-10">
      <PageTitle title="Joining form" detail="Each part is saved as you go, so you can stop and come back." />
      <Loaded read={read}>
        {(joiners) => {
          const joiner = joiners.find((entry) => entry.player === params.get('player')) ?? joiners.find((entry) => leftOf(entry).length > 0) ?? joiners[0];
          if (!joiner) return <Panel><Empty>There's no joining form for you. An academy asks for one when a player joins its squads.</Empty></Panel>;
          return (
            <>
              {joiners.length > 1 ? <Field id="joiner" label="Player"><Choice id="joiner" value={joiner.player} onChange={(player) => setParams({ player })} options={joiners.map((entry) => ({ value: entry.player, label: `${wholeName({ name: entry.name })}, ${entry.team}` }))} /></Field> : null}
              <p className="text-sm text-muted-foreground">{wholeName({ name: joiner.name })}, {joiner.team}, {joiner.academy}</p>
              <JoiningForm key={joiner.player} joiner={joiner} />
              <Button variant="outline" className="min-h-11" asChild><Link to="/dashboard">{leftOf(joiner).length ? 'Finish later' : 'Go to Home'}</Link></Button>
            </>
          );
        }}
      </Loaded>
    </div>
  );
  return isMobile ? <MobileLayout headerTitle="Joining form">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
