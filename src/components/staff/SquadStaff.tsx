import { useQuery } from '@tanstack/react-query';

import { LoadProblem } from '@/components/academy/parts';
import { EmptyNote } from '@/components/layout/PageHeader';
import { Crest } from '@/components/layout/TeamPicker';
import { QualificationList } from '@/components/staff/QualificationList';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { peopleWith, roleWords } from '@/lib/academy/staff';
import { loadTeamQualifications, QUALIFICATIONS_NOTE } from '@/lib/qualifications';
import { Link } from '@/lib/router-compat';
import { loadTeamPeople } from '@/services/academySquadsService';

/** Who works with a team, what they do and what they have trained in. */
export function SquadStaff({ teamId }: { teamId: string }) {
  const { user } = useAuth();
  const read = useQuery({
    queryKey: ['squad-staff', teamId],
    queryFn: async () => {
      const [people, added, manage] = await Promise.all([loadTeamPeople([teamId]), loadTeamQualifications(supabase, [teamId]), supabase.rpc('can_manage_team_staff', { p_team_id: teamId })]);
      return { people: peopleWith(people, teamId), added, manages: manage.data === true };
    },
  });
  if (read.error && !read.data) return <LoadProblem error={read.error} retry={() => void read.refetch()} />;
  if (!read.data) return <div aria-label="Loading" className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>;
  const { people, added, manages } = read.data;
  const manage = manages ? <Button variant="outline" className="min-h-11" asChild><Link to={`/staff?team=${teamId}`}>Add or change staff</Link></Button> : null;
  if (people.length === 0) return <EmptyNote title="No staff yet" action={manage}>The coaches and helpers who look after this team appear here.</EmptyNote>;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted-foreground">{people.length === 1 ? 'One person works with this team' : `${people.length} people work with this team`}</p>
        {manage}
      </div>
      <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {people.map((person) => {
          const you = person.id === user?.id;
          return (
            <li key={person.id} className="rounded-lg bg-card p-4">
              <div className="flex items-center gap-3">
                <Crest name={person.name} size={44} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-[17px] font-semibold leading-[22px] [overflow-wrap:anywhere]">{person.name}{you ? ' (you)' : ''}</h3>
                  <p className="text-[15px] leading-5 text-primary">{roleWords(person.roles)}</p>
                </div>
              </div>
              <QualificationList items={added.get(person.id)} name={person.name} />
              {you ? <Link to="/profile#qualifications" className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-4">{added.get(person.id)?.length ? 'Change your qualifications' : 'Add your qualifications'}</Link> : null}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{QUALIFICATIONS_NOTE}</p>
    </div>
  );
}
