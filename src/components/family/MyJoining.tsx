import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ClipboardList } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { leftOf, leftText } from '@/lib/academy/joining';
import { wholeName } from '@/lib/playerNames';
import { Link } from '@/lib/router-compat';
import { loadMyJoining } from '@/services/academyJoiningService';
import { JOINING_KEY } from './JoiningForm';

export function useMyJoining() {
  const { user } = useAuth();
  return useQuery({ queryKey: [...JOINING_KEY, user?.id], queryFn: loadMyJoining, enabled: !!user?.id, staleTime: 60_000 });
}

/** The way in to a joining form that isn't finished. Nothing shows once it is. */
export function MyJoining() {
  const waiting = (useMyJoining().data ?? []).filter((joiner) => leftOf(joiner).length > 0);
  if (waiting.length === 0) return null;
  return (
    <ul aria-label="Joining forms" className="grid gap-3 md:grid-cols-2">
      {waiting.map((joiner) => (
        <li key={joiner.player}>
          <Link to={`/joining?player=${joiner.player}`} className="flex min-h-14 items-center gap-3 rounded-lg bg-card p-3 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ClipboardList className="h-6 w-6 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1"><span className="block text-[17px] font-semibold leading-[22px]">Joining form for {wholeName({ name: joiner.name })}</span><span className="block text-[13px] font-semibold text-warning">{leftText(leftOf(joiner).length)}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
