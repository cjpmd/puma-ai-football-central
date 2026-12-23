import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MobileLayout } from '@/components/layout/MobileLayout';
import { SafeDashboardLayout } from '@/components/layout/SafeDashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { useMobileDetection } from '@/hooks/useMobileDetection';
import { areasFor, levelLabel, type AcademyAccess, type Area, type Level } from '@/lib/academy/rules';
import { Link, useParams } from '@/lib/router-compat';
import { cn } from '@/lib/utils';
import { loadAcademy, loadAccess, type Academy } from '@/services/academyService';
import { Loaded, LoadProblem } from './parts';

const areaLabel: Record<Area, string> = {
  overview: 'Overview',
  players: 'Players',
  growth: 'Growth and load',
  injuries: 'Injuries',
  food: 'Food',
  season: 'Next season',
  recruitment: 'Recruitment',
  wellbeing: 'Wellbeing',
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
        return (
          <div className="mx-auto max-w-6xl space-y-5 pb-10">
            <div>
              <p className="text-sm font-semibold">{context.academy.name}</p>
              <p className="text-xs text-muted-foreground">
                {context.academy.framework === 'cas' ? 'Club Academy Scotland' : 'EPPP'}
                {context.academy.level ? `, ${levelLabel[context.academy.level as Level]}` : ''}
              </p>
              <nav aria-label="Academy" className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-1">
                {areas.map((entry) => (
                  <Link
                    key={entry}
                    to={areaPath(id, entry)}
                    {...(entry === area ? { 'aria-current': 'page' as const, ref: showTab } : {})}
                    className={cn(
                      'flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium',
                      entry === area ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    {areaLabel[entry]}
                  </Link>
                ))}
              </nav>
            </div>
            {areas.includes(area) ? children(context) : <LoadProblem error={new Error('not_allowed')} retry={() => undefined} />}
          </div>
        );
      }}
    </Loaded>
  );
  return isMobile ? <MobileLayout headerTitle="Academy">{body}</MobileLayout> : <SafeDashboardLayout>{body}</SafeDashboardLayout>;
}
