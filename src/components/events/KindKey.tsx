import { type EventKind, kindBar, kindOfEvent, kindWords } from '@/lib/event-kinds';
import { cn } from '@/lib/utils';

const order = Object.keys(kindWords) as EventKind[];

export const KindDot = ({ type, className }: { type: string; className?: string }) => <span aria-hidden className={cn('h-2.5 w-2.5 shrink-0 rounded-full', kindBar(type), className)} />;

/** What each colour on a calendar means, for the kinds that are on it. */
export function KindKey({ types, className }: { types: Iterable<string>; className?: string }) {
  const here = new Set([...types].map(kindOfEvent));
  if (here.size === 0) return null;
  return (
    <ul aria-label="What the colours mean" className={cn('flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px] text-muted-foreground', className)}>
      {order.filter((kind) => here.has(kind)).map((kind) => <li key={kind} className="flex items-center gap-1.5"><KindDot type={kind === 'cup' ? 'tournament' : kind} />{kindWords[kind]}</li>)}
    </ul>
  );
}
