import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Heading, SquadRow } from '@/components/lineup/chips';
import { Button } from '@/components/ui/button';
import { useAvailabilityBasedSquad } from '@/hooks/useAvailabilityBasedSquad';
import { logger } from '@/lib/logger';
import { plainError } from '@/lib/plain-error';
import { pickedName } from '@/lib/playerNames';
import { SquadPlayer } from '@/types/teamSelection';

interface AvailabilityDrivenSquadManagementProps {
  teamId: string;
  eventId: string;
  onSquadChange?: (squadPlayers: SquadPlayer[]) => void;
  allTeamSelections?: { squadPlayers?: { id: string }[]; teamNumber: number }[];
  currentTeamIndex?: number;
  /** Goes up each time someone replies to the event. */
  repliesVersion?: number;
  readOnly?: boolean;
}

/** Who is in a training group. Each press is saved at once. */
export const AvailabilityDrivenSquadManagement: React.FC<AvailabilityDrivenSquadManagementProps> = ({
  teamId,
  eventId,
  onSquadChange,
  allTeamSelections = [],
  currentTeamIndex = 0,
  repliesVersion,
  readOnly = false,
}) => {
  const { availablePlayers, squadPlayers, loading, assignPlayerToSquad, removePlayerFromSquad, reload } = useAvailabilityBasedSquad(teamId, eventId, currentTeamIndex, repliesVersion);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());

  // Format squad players for parent component
  const squadPlayersFormatted = useMemo(() => {
    return squadPlayers
      .map(player => ({
        id: player.id,
        name: player.name,
        squadNumber: player.squadNumber,
        type: player.type,
        availabilityStatus: player.availabilityStatus,
        squadRole: (player.squadRole || 'player') as 'player' | 'captain' | 'vice_captain',
        ...(player.photo_url !== undefined ? { photo_url: player.photo_url } : {})
      }))
      .sort((a, b) => {
        // Primary sort: availability status (available -> pending -> unavailable)
        const availabilityOrder = { available: 1, pending: 2, unavailable: 3 };
        const aOrder = availabilityOrder[a.availabilityStatus as keyof typeof availabilityOrder] || 4;
        const bOrder = availabilityOrder[b.availabilityStatus as keyof typeof availabilityOrder] || 4;
        
        if (aOrder !== bOrder) {
          return aOrder - bOrder;
        }
        
        // Secondary sort: squad number
        return a.squadNumber - b.squadNumber;
      });
  }, [squadPlayers]);

  // Notify parent component when squad changes. The parent's function is new on every draw, so it is not a reason to notify.
  const reportSquad = useRef(onSquadChange);
  reportSquad.current = onSquadChange;
  useEffect(() => {
    if (!loading && reportSquad.current) {
      logger.log('Notifying parent of squad change:', squadPlayersFormatted);
      reportSquad.current(squadPlayersFormatted);
    }
  }, [squadPlayersFormatted, loading]);

  if (loading) return <p role="status" className="py-6 text-[15px] text-muted-foreground">Loading the squad…</p>;

  const picked = new Set(squadPlayers.map((player) => player.id));
  const everyone = [...squadPlayers, ...availablePlayers].sort((a, b) => a.squadNumber - b.squadNumber);
  const going = availablePlayers.filter((player) => player.availabilityStatus === 'available');
  const change = async (ids: string[], work: (id: string) => Promise<void>) => {
    setBusy(new Set(ids));
    try {
      for (const id of ids) await work(id);
    } catch (error) {
      toast.error(`Not saved. ${plainError((error as { message?: string }).message ?? '')}`);
    } finally {
      setBusy(new Set());
    }
  };
  const elsewhere = (id: string) => allTeamSelections.find((team, index) => index !== currentTeamIndex && team.squadPlayers?.some((player) => player.id === id));

  return (
    <section>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <Heading>Squad · {squadPlayers.length} of {everyone.length} in</Heading>
        {!readOnly && going.length > 0 ? <Button variant="outline" disabled={busy.size > 0} onClick={() => void change(going.map((player) => player.id), (id) => assignPlayerToSquad(id, 'player'))}>Add everyone going ({going.length})</Button> : null}
      </div>
      {everyone.length === 0 ? (
        <div className="space-y-3 py-6">
          <p className="text-[15px] text-muted-foreground">Nobody in the squad yet. Add players on the Squad page.</p>
          <Button variant="outline" onClick={reload}>Look again</Button>
        </div>
      ) : null}
      <div className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {everyone.map((player) => {
          const isIn = picked.has(player.id);
          const other = elsewhere(player.id);
          const out = player.availabilityStatus === 'unavailable';
          const notes = [player.availabilityStatus === 'available' ? 'Going' : out ? "Can't make it" : 'No reply', ...(player.fromTeam ? [player.fromTeam] : []), ...(other ? [`Group ${other.teamNumber}`] : [])];
          const where = isIn ? 'In' : out || readOnly ? '' : 'Add';
          return (
            <SquadRow
              key={player.id}
              number={player.squadNumber}
              name={pickedName(player)}
              notes={notes}
              going={player.availabilityStatus === 'available'}
              where={where}
              picked={isIn}
              disabled={readOnly || busy.size > 0 || (out && !isIn)}
              label={`${pickedName(player)}, number ${player.squadNumber}, ${notes.join(', ')}, ${isIn ? 'in the session, press to take out' : 'not in the session, press to add'}`}
              onPress={() => void change([player.id], (id) => (isIn ? removePlayerFromSquad(id) : assignPlayerToSquad(id, 'player')))}
            />
          );
        })}
      </div>
    </section>
  );
};
