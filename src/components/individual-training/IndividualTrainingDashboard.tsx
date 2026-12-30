import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';

import { PlayerPlanList } from '@/components/training/PlayerPlanList';
import { PlayerPlans } from '@/components/training/PlayerPlans';
import { useRunsTeam, type TrainingPlayer } from '@/components/training/useTrainingPlayers';
import { Button } from '@/components/ui/button';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { useAuth } from '@/contexts/AuthContext';
import { shownName } from '@/lib/playerNames';

interface IndividualTrainingDashboardProps {
  userPlayers?: Array<{ id: string; name: string; team_id: string }>;
}

/** The plans of the players it is given, and of nobody else: one player's straight away, or a list to choose from. */
export function IndividualTrainingDashboard({ userPlayers = [] }: IndividualTrainingDashboardProps) {
  const { connectedPlayers } = useAuth();
  const runsTeam = useRunsTeam();
  const [openId, setOpenId] = useState<string | null>(null);
  const players: TrainingPlayer[] = userPlayers.map((player) => ({
    ...player,
    teamName: null,
    mine: (connectedPlayers ?? []).some((one) => one.id === player.id),
    asCoach: runsTeam?.(player.team_id) ?? false,
  }));
  const open = players.length === 1 ? players[0]! : players.find((player) => player.id === openId);

  if (!runsTeam) return <LoadingSpinner size="md" />;
  if (players.length === 0) return <p className="text-muted-foreground">No players here yet.</p>;
  if (!open) return <PlayerPlanList players={players} onOpen={(player) => setOpenId(player.id)} />;
  return (
    <div className="space-y-4">
      {players.length > 1 ? (
        <div>
          <Button variant="ghost" className="-ml-3 h-11" onClick={() => setOpenId(null)}>
            <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
            All players
          </Button>
          <h2 className="text-2xl font-bold text-white">{shownName(open)}</h2>
        </div>
      ) : null}
      <PlayerPlans key={open.id} player={open} />
    </div>
  );
}
