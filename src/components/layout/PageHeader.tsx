import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** The top of every page on a computer: one title in the phone app's lettering, a line under it, and what can be done. */
export function PageHeader({ title, detail, actions, lead, asWritten = false, className }: {
  title: ReactNode;
  /** One short line: how many, which team, which month. */
  detail?: ReactNode;
  actions?: ReactNode;
  /** A crest or face before the title. */
  lead?: ReactNode;
  /** Keeps small letters, for the name of a team or club ("2015s"). */
  asWritten?: boolean;
  className?: string;
}) {
  return (
    <header className={cn('flex flex-wrap items-end justify-between gap-x-6 gap-y-4', className)}>
      <div className="flex min-w-0 items-center gap-4">
        {lead}
        <div className="min-w-0">
          <h1 className={cn('text-[40px] leading-[46px] text-foreground', !asWritten && 'uppercase')}>{title}</h1>
          {detail ? <p className="mt-0.5 text-[15px] leading-5 text-muted-foreground">{detail}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** The heading over a list, as on the phone. */
export function SectionHeading({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex min-h-7 items-center justify-between gap-4', className)}>
      <h2 className="font-display text-[22px] font-bold uppercase leading-7 text-foreground">{children}</h2>
      {action}
    </div>
  );
}

/** Said where a list has nothing in it yet, with the way to fill it. */
export function EmptyNote({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-lg bg-card px-6 py-10 text-center">
      <p className="text-[17px] font-semibold text-foreground">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-md text-[15px] text-muted-foreground">{children}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** One number with what it counts under it. */
export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="rounded-lg bg-card px-4 py-3">
      <p className={cn('font-display text-[34px] font-bold leading-9 tabular-nums', tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-destructive' : tone === 'warn' ? 'text-warning' : 'text-foreground')}>{value}</p>
      <p className="text-[13px] leading-[18px] text-muted-foreground">{label}</p>
    </div>
  );
}
