import { useMemo } from 'react';
import {
  BarChart3, Building2, Bus, CalendarDays, CreditCard, Dumbbell, GraduationCap, House, Shield, Shirt, Sparkles, UserCog, Users, UserRound, Video, type LucideIcon,
} from 'lucide-react';

import { useAuth } from '@/contexts/AuthContext';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { useSmartView } from '@/contexts/SmartViewContext';
import { useShowMedia } from '@/hooks/useMedia';
import { useMyAcademies } from '@/hooks/useMyAcademies';
import { useShowTrips } from '@/hooks/useTrips';

export interface NavigationItem {
  name: string;
  href: string;
  icon: LucideIcon;
}
export interface NavigationGroup {
  /** Nothing over the first group: it is the same five places as the phone's tab bar. */
  title: string | null;
  items: NavigationItem[];
}

const home = { name: 'Home', href: '/dashboard', icon: House };
const schedule = { name: 'Schedule', href: '/calendar', icon: CalendarDays };
const squad = { name: 'Squad', href: '/players', icon: Shirt };
const training = { name: 'Training', href: '/training', icon: Dumbbell };
const analytics = { name: 'Analytics', href: '/analytics', icon: BarChart3 };

/** The menu down the side on a computer. The words match the phone app's, and each place is named once. */
export const useSmartNavigation = (): { groups: NavigationGroup[] } => {
  const { currentView } = useSmartView();
  const { connectedPlayers } = useAuth();
  const { hasPermission } = useAuthorization();
  const academies = useMyAcademies();
  const showTrips = useShowTrips();
  const showMedia = useShowMedia();

  const hasPlayers = connectedPlayers.length > 0;
  const seesAnalytics = hasPermission({ resource: 'analytics', action: 'view' });
  const managesStaff = hasPermission({ resource: 'staff', action: 'manage' });
  const managesUsers = hasPermission({ resource: 'users', action: 'manage' });

  const groups = useMemo((): NavigationGroup[] => {
    const teams = { name: 'Teams', href: '/teams', icon: Shield };
    const clubs = { name: 'Clubs', href: '/clubs', icon: Building2 };
    const staff = { name: 'Staff', href: '/staff', icon: UserCog };
    const people = { name: 'People', href: '/users', icon: Users };
    const main: NavigationItem[] =
      currentView === 'parent' || currentView === 'player'
        ? [home, schedule, ...(hasPlayers ? [{ name: 'My player', href: '/child-progress', icon: UserRound }, training, analytics] : [])]
        : [home, schedule, squad, training, ...(currentView !== 'coach' || seesAnalytics ? [analytics] : [])];
    const manage: NavigationItem[] = {
      parent: [],
      player: [],
      coach: [],
      team_manager: [teams, ...(managesStaff ? [staff] : [])],
      club_admin: [clubs, teams, staff, ...(managesUsers ? [people] : [])],
      global_admin: [clubs, teams, staff, people, { name: 'Subscriptions', href: '/subscriptions', icon: CreditCard }, { name: 'Play styles', href: '/admin/play-styles', icon: Sparkles }],
    }[currentView];
    const more: NavigationItem[] = [
      ...academies.map((academy) => ({ name: academy.name, href: `/academy/${academy.id}`, icon: GraduationCap })),
      ...(showMedia ? [{ name: 'Video and numbers', href: '/video-numbers', icon: Video }] : []),
      ...(showTrips ? [{ name: 'Trips away', href: '/trips', icon: Bus }] : []),
    ];
    return [{ title: null, items: main }, { title: 'Manage', items: manage }, { title: 'More', items: more }].filter((group) => group.items.length > 0);
  }, [currentView, hasPlayers, seesAnalytics, managesStaff, managesUsers, academies, showTrips, showMedia]);

  return { groups };
};
