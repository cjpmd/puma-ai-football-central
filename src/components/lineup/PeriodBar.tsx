import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PeriodBarProps {
  periods: readonly { number: number; minutes: number }[];
  index: number;
  onChange: (index: number) => void;
  /** Leave out where periods can only be looked at. */
  onAdd?: (() => void) | undefined;
}

/** The match from start to finish on one line, as on the phone: each period as wide as it is long, sliding sideways once there are too many to fit. */
export function PeriodBar({ periods, index, onChange, onAdd }: PeriodBarProps) {
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    chosen.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index, periods.length]);
  const starts = periods.map((_, at) => periods.slice(0, at).reduce((sum, period) => sum + period.minutes, 0));
  return (
    <div className="flex items-center gap-2">
      <div role="group" aria-label="Periods" className="flex min-w-0 flex-1 gap-[3px] overflow-x-auto rounded-xl">
        {periods.map((period, at) => (
          <button
            key={period.number}
            type="button"
            {...(at === index ? { ref: chosen } : {})}
            aria-pressed={at === index}
            aria-label={`Period ${period.number}, minutes ${starts[at]} to ${starts[at]! + period.minutes}`}
            onClick={() => onChange(at)}
            style={{ flexGrow: period.minutes, flexBasis: 0 }}
            className={cn(
              'flex h-12 min-w-[46px] flex-col items-center justify-center rounded-[5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
              at === index ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-primary/15',
            )}
          >
            <span className="font-display text-[19px] font-semibold leading-[22px]">{period.number}</span>
            <span className={cn('text-xs leading-[15px] tabular-nums', at !== index && 'text-muted-foreground')}>{period.minutes}'</span>
          </button>
        ))}
      </div>
      {onAdd ? (
        <button type="button" aria-label="Add period" onClick={onAdd} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary transition-colors hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-ring">
          <Plus className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  );
}
