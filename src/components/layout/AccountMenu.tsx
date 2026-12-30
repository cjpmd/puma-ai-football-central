import { ChevronsUpDown, LogOut, UserRound } from 'lucide-react';

import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import { useSmartView, type ViewRole } from '@/contexts/SmartViewContext';
import { useNavigate } from '@/lib/router-compat';
import { Crest } from './TeamPicker';

const words: Record<ViewRole, string> = { parent: 'Parent', player: 'Player', coach: 'Coach', team_manager: 'Team manager', club_admin: 'Club admin', global_admin: 'System admin' };

/** Who is signed in, what they are looking at the site as, their details and the way out. */
export function AccountMenu() {
  const { profile, user, signOut } = useAuth();
  const { currentView, setCurrentView, availableViews, isMultiRoleUser } = useSmartView();
  const navigate = useNavigate();
  const name = profile?.name || user?.email || 'Your account';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${name}, ${words[currentView]}. Account menu`} className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent">
        <Crest name={name} src={profile?.avatar_url} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold leading-5 text-foreground">{name}</span>
          <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{words[currentView]}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        {isMultiRoleUser ? (
          <>
            <DropdownMenuLabel className="text-[13px] font-medium text-muted-foreground">See Origin as</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={currentView} onValueChange={(view) => setCurrentView(view as ViewRole)}>
              {availableViews.map((view) => <DropdownMenuRadioItem key={view} value={view} className="min-h-9">{words[view]}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem className="min-h-9 gap-2" onSelect={() => navigate('/profile')}><UserRound className="h-4 w-4" />Your details</DropdownMenuItem>
        <DropdownMenuItem className="min-h-9 gap-2" onSelect={() => { void signOut().then(() => navigate('/login')); }}><LogOut className="h-4 w-4" />Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
