import { useQuery } from '@tanstack/react-query';
import { areaPath } from '@/components/academy/AcademyShell';
import { useAcademyTeams } from '@/hooks/useAcademyTeams';
import { usePathwayTeams } from '@/hooks/usePathwayTeams';
import { supabase } from '@/integrations/supabase/client';
import { Link } from '@/lib/router-compat';

/** Where a team sits in its club, in Team settings: in the academy, in a year group, or in neither yet. */
export function TeamPlace({ teamId, clubName, inYearGroup }: { teamId: string; clubName: string | null; inYearGroup: boolean }) {
  const academyId = useAcademyTeams().get(teamId);
  const sendsUp = usePathwayTeams().get(teamId);
  const academy = useQuery({
    queryKey: ['academy', academyId, 'name'],
    queryFn: async () => {
      const { data, error } = await supabase.from('academies').select('name').eq('id', academyId!).maybeSingle();
      if (error) throw error;
      return data?.name ?? null;
    },
    enabled: !!academyId,
  });
  const small = 'mt-2 text-sm text-muted-foreground';
  if (academyId) {
    return (
      <p className={small}>
        Part of {academy.data ?? 'the academy'}{clubName ? ` at ${clubName}` : ''}. The academy looks after its age groups, so it doesn't need a club year group.{' '}
        <Link className="underline underline-offset-4" to={areaPath(academyId, 'teams')}>See the academy's teams</Link>
      </p>
    );
  }
  return (
    <>
      {inYearGroup ? null : <p className={small}>Not in one of {clubName ? `${clubName}'s` : "the club's"} year groups yet. A club administrator can add it. A first team doesn't need one.</p>}
      {sendsUp ? <p className={small}>You can call up players from {sendsUp} when you pick a team.</p> : null}
    </>
  );
}
