import { Menu } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { RoleDebugPanel } from '@/components/debug/RoleDebugPanel';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useAuthorization } from '@/contexts/AuthorizationContext';
import { useSmartNavigation } from '@/hooks/useSmartNavigation';
import { Link, useLocation } from '@/lib/router-compat';
import { cn } from '@/lib/utils';
import { AccountMenu } from './AccountMenu';
import { TeamPicker } from './TeamPicker';

const Wordmark = () => (
  <span className="flex items-center gap-2.5">
    <img src="/brand/stopwatch-mark.svg" alt="" className="h-8 w-8" />
    <span className="font-display text-2xl font-bold uppercase leading-none text-foreground">Origin Sports</span>
  </span>
);

/** The menu: which team, the same places as the phone's tab bar, then what this person manages. */
function SideMenu({ onChosen }: { onChosen?: () => void }) {
  const { pathname } = useLocation();
  const { groups } = useSmartNavigation();
  return (
    <div className="flex h-full flex-col gap-4 p-3">
      <div className="px-2.5 pt-3"><Wordmark /></div>
      <TeamPicker />
      <nav aria-label="Main" className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {groups.map((group) => (
          <div key={group.title ?? 'main'} className="mb-4">
            {group.title ? <p className="px-2.5 pb-1.5 pt-1 font-display text-[15px] font-semibold uppercase leading-5 text-muted-foreground">{group.title}</p> : null}
            <ul className="space-y-0.5">
              {group.items.map(({ name, href, icon: Icon }) => {
                const here = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <li key={href}>
                    <Link
                      to={href}
                      aria-current={here ? 'page' : undefined}
                      onClick={onChosen}
                      className={cn(
                        'flex min-h-10 items-center gap-3 rounded-lg px-2.5 text-[15px] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
                        here ? 'bg-primary/15 font-semibold text-primary' : 'text-foreground hover:bg-accent',
                      )}
                    >
                      <Icon className={cn('h-5 w-5 shrink-0', !here && 'text-muted-foreground')} aria-hidden />
                      <span className="truncate">{name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <AccountMenu />
    </div>
  );
}

/** Every signed-in page on a computer: the menu at the side, and the page itself with nothing above it. */
export function DashboardLayout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { isGlobalAdmin } = useAuthorization();
  return (
    <div className="safe-area-root flex h-dvh overflow-hidden">
      <aside className="hidden w-64 shrink-0 bg-sidebar lg:block"><SideMenu /></aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 px-4 lg:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><Button aria-label="Menu" variant="ghost" size="icon"><Menu className="h-6 w-6" /></Button></SheetTrigger>
            <SheetContent side="left" className="w-72 bg-sidebar p-0">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SideMenu onChosen={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <Wordmark />
        </div>
        <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-16 pt-2 sm:px-8 lg:pt-8">
          <div className="mx-auto w-full max-w-[1240px]">{children}</div>
        </main>
      </div>
      {isGlobalAdmin && import.meta.env.DEV ? <RoleDebugPanel /> : null}
    </div>
  );
}
