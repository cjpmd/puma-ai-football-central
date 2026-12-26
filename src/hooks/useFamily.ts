import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { loadFamilyPlan } from '@/services/academyService';
import { loadPassport } from '@/services/academyCareService';
import { loadFamily } from '@/services/familyService';

/** Everything for the players linked to this account. Read only for people who have some. */
export function useFamily() {
  const { user, connectedPlayers } = useAuth();
  return useQuery({ queryKey: ['family', user?.id], queryFn: loadFamily, enabled: !!user?.id && (connectedPlayers?.length ?? 0) > 0, staleTime: 30_000 });
}

/** Whether a child has anything to show under Academy: a plan now, or a passport from before. A failed read still shows it, so the problem can be seen there. */
export function useHasAcademy(playerId: string | undefined): boolean {
  const plan = useQuery({ queryKey: ['family-plan', playerId], queryFn: () => loadFamilyPlan(playerId!), enabled: !!playerId });
  const before = useQuery({ queryKey: ['family-care', 'passport', playerId], queryFn: () => loadPassport(playerId!), enabled: !!playerId && plan.data === null });
  if (plan.data || plan.isError || before.isError) return true;
  return !!before.data && [before.data.goals, before.data.reviews, before.data.notes, before.data.milestones].some((list) => list?.length > 0);
}
