import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { areaGroups, areasFor, levelLabel, type AcademyAccess, type Area, type Level } from '@/lib/academy/rules';
import { Link, useParams } from '@/lib/router-compat';
import { cn } from '@/lib/utils';
import { loadAcademy, loadAccess, type Academy } from '@/services/academyService';
import { Loaded, LoadProblem } from './parts';

const areaLabel: Record<Area, string> = {
  overview: 'Overview',
  meeting: 'Staff meeting',
  players: 'Players',
  playing: 'Playing time',
  video: 'Video',
  mind: 'Mind skills',
  school: 'School and life',
  growth: 'Growth and load',
  late: 'Late developers',
  tests: 'Fitness tests',
  injuries: 'Injuries',
  food: 'Food',
  season: 'Next season',
  steps: 'First-team steps',
  recruitment: 'Recruitment',
  wellbeing: 'Wellbeing',
  coaches: 'Coaches',
  standards: 'Standards',
  settings: 'Settings',
};
export const areaPath = (academyId: string, area: Area) => `/academy/${academyId}${area === 'overview' ? '' : `/${area}`}`;

export interface AcademyContext {
  academy: Academy;
  access: AcademyAccess;
}

/** On a phone the areas scroll sideways: bring the open one fully into view. */
const showTab = (tab: HTMLAnchorElement | null) => tab?.scrollIntoView({ block: 'nearest', inline: 'center' });

/** The frame around every academy page: who the person is there, the areas they can open, and the page itself. */
export function AcademyShell({ area, children }: { area: Area; children: (context: AcademyContext) => ReactNode }) {
  const { id = '' } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { isGlobalAdmin, loading } = useAuthorization();
  const isMobile = useMobileDetection();
  const read = useQuery({
    queryKey: ['academy', id, 'context', user?.id, isGlobalAdmin],
    queryFn: async () => {
      const [academy, access] = await Promise.all([loadAcademy(id), loadAccess(id, user!.id, isGlobalAdmin)]);
      return { academy, access };
    },
    enabled: !!id && !!user?.id && !loading,
  });

  const body = (
    <Loaded read={read}>
      {(context) => {
        const areas = areasFor(context.access);
        const groups = areaGroups.map((group) => ({ ...group, areas: group.areas.filter((entry) => areas.includes(entry)) })).filter((group) => group.areas.length);
        const here = groups.find((group) => group.areas.includes(area));
        const tab = (current: boolean) => cn('flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium', current ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground');
        return (
          <div className="mx-auto max-w-6xl space-y-5 pb-10">
            <div>
              <p className="text-sm font-semibold">{context.academy.name}</p>
              <p className="text-xs text-muted-foreground">
                {context.academy.framework === 'cas' ? 'Club Academy Scotland' : 'EPPP'}
                {context.academy.level ? `, ${levelLabel[context.academy.level as Level]}` : ''}
              </p>
              <nav aria-label="Academy" className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-1">
                {groups.map((group) => (
                  <Link key={group.label} to={areaPath(id, group.areas[0]!)} {...(group === here ? { 'aria-current': 'true' as const, ref: showTab } : {})} className={tab(group === here)}>
                    {group.areas.length === 1 ? areaLabel[group.areas[0]!] : group.label}
                  </Link>
                ))}
              </nav>
              {here && here.areas.length > 1 ? (
                <nav aria-label={here.label} className="-mx-1 flex gap-1 overflow-x-auto border-t border-border px-1 pt-1">
                  {here.areas.map((entry) => (
                    <Link
                      key={entry}
                      to={areaPath(id, entry)}
                      {...(entry === area ? { 'aria-current': 'page' as const, ref: showTab } : {})}
                      className={cn('flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm', entry === area ? 'border-primary font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground')}
                    >
                      {areaLabel[entry]}
                    </Link>
                  ))}
                </nav>
              ) : null}
            </div>
            {areas.includes(area) ? children(context) : <LoadProblem error={new Error('not_allowed')} retry={() => undefined} />}
          </div>
        );
      }}
    </Loaded>
  );
  return isMobile ? <MobileLayout headerTitle="Academy">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
