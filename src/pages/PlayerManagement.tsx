import { useState } from 'react';

import { IndividualTrainingDashboard } from '@/components/individual-training/IndividualTrainingDashboard';
import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { TeamSelect } from '@/components/layout/TeamSelect';
import { PlayerManagement } from '@/components/players/PlayerManagement';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { Link } from '@/lib/router-compat';

const PlayerManagementPage = () => {
  const { connectedPlayers } = useAuth();
  const { team, teams, choose } = useChosenTeam();
  const [tab, setTab] = useState('players');
  const own = connectedPlayers.filter((player) => player.team?.id === team?.id).map((player) => ({ id: player.id, name: player.name, team_id: player.team.id }));
  return (
    <SafeDashboardLayout>
      <div className="space-y-6">
        <PageHeader title="Squad" detail={team ? [team.name, team.ageGroup, team.gameFormat].filter(Boolean).join(' · ') : null} actions={<TeamSelect team={team} teams={teams} onChoose={choose} />} />
        {team ? (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="players">Players</TabsTrigger>
              <TabsTrigger value="training">Training plans</TabsTrigger>
            </TabsList>
            <TabsContent value="players" className="mt-5"><PlayerManagement key={team.id} team={team} /></TabsContent>
            <TabsContent value="training" className="mt-5"><IndividualTrainingDashboard userPlayers={own} /></TabsContent>
          </Tabs>
        ) : (
          <EmptyNote title="No team yet" action={<Button asChild><Link to="/teams">Add a team</Link></Button>}>Players belong to a team, so start with one.</EmptyNote>
        )}
      </div>
    </SafeDashboardLayout>
  );
};

export default PlayerManagementPage;
