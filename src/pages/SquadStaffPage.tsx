import { ArrowLeft } from 'lucide-react';

import { EmptyNote, PageHeader } from '@/components/layout/PageHeader';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { TeamSelect } from '@/components/layout/TeamSelect';
import { SquadStaff } from '@/components/staff/SquadStaff';
import { Button } from '@/components/ui/button';
import { useChosenTeam } from '@/hooks/useChosenTeam';
import { useRunsTeam } from '@/hooks/useRunsTeam';
import { Link } from '@/lib/router-compat';

/** Squad, Staff: a page of its own, so Back from it returns to the squad. */
export default function SquadStaffPage() {
  const { team, teams, choose } = useChosenTeam();
  const runs = useRunsTeam(team?.id);
  return (
    <SafeDashboardLayout>
      <div className="space-y-5">
        <Button variant="ghost" className="-ml-3 min-h-11" asChild><Link to="/players"><ArrowLeft />Squad</Link></Button>
        <PageHeader title="Staff" detail={team?.name} actions={<TeamSelect team={team} teams={teams} onChoose={choose} />} />
        {!team ? <EmptyNote title="No team yet">Staff belong to a team, so start with one.</EmptyNote>
          : runs === false ? <EmptyNote title="For the team's staff">The staff list is for the people who run this team.</EmptyNote>
            : <SquadStaff key={team.id} teamId={team.id} />}
      </div>
    </SafeDashboardLayout>
  );
}
