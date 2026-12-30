import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { ChevronDown, Minus, Plus } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** One of a few to choose from, as on the phone: lilac when it is the one on screen. */
export function Chip({ on = false, quiet = false, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; quiet?: boolean }) {
  return (
    <button
      type="button"
      {...(quiet ? {} : { 'aria-pressed': on })}
      className={cn(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        on ? 'bg-primary font-semibold text-primary-foreground' : quiet ? 'bg-secondary text-primary hover:bg-primary/15' : 'bg-secondary text-foreground hover:bg-primary/15',
        className,
      )}
      {...props}
    />
  );
}

export interface Choice {
  key: string;
  label: string;
  onPick: () => void;
}

/** A choice that shows what it is set to and opens a short list. */
export function ChoiceMenu({ title, value, choices }: { title: string; value: string; choices: Choice[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${title}: ${value}`} className="flex min-h-14 min-w-0 flex-1 basis-32 items-center justify-between gap-2 rounded-lg bg-secondary px-4 py-2 text-left transition-colors hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <span className="min-w-0">
          <span className="block text-[13px] leading-4 text-muted-foreground">{title}</span>
          <span className="block truncate text-[17px] font-semibold leading-6 text-primary">{value}</span>
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
        {choices.map((choice) => (
          <DropdownMenuItem key={choice.key} className="min-h-11 text-[15px]" onSelect={choice.onPick}>
            {choice.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A number changed a step at a time. */
export function Stepper({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  const button = 'flex h-11 w-11 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-primary/15 disabled:opacity-40';
  return (
    <div role="group" aria-label={label} className="flex min-h-14 flex-1 basis-48 items-center gap-1 rounded-lg bg-secondary py-1 pl-4 pr-1">
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-4 text-muted-foreground">{label}</span>
        <span className="block text-[17px] font-semibold leading-6 tabular-nums" aria-live="polite">{value}</span>
      </span>
      <button type="button" className={button} disabled={value <= min} aria-label={`${label}: fewer`} onClick={() => set(value - step)}><Minus className="h-4 w-4" /></button>
      <button type="button" className={button} disabled={value >= max} aria-label={`${label}: more`} onClick={() => set(value + step)}><Plus className="h-4 w-4" /></button>
    </div>
  );
}

export const Heading = ({ children, className }: { children: ReactNode; className?: string }) => (
  <h3 className={cn('font-display text-[17px] font-semibold uppercase leading-6 tracking-wide text-muted-foreground', className)}>{children}</h3>
);

export interface SquadRowProps {
  number: number | null;
  name: string;
  /** "Going", "Doubtful", "Goalkeeper". */
  notes: string[];
  going: boolean;
  /** Where they stand in the team: "DL", "Bench", "Team 2". */
  where: string;
  picked: boolean;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** A player in the squad list: the number, the name with their reply, and where they stand. Pressing it picks them. */
export function SquadRow({ number, name, notes, going, where, picked, label, onPress, disabled }: SquadRowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
      className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
    >
      <span className="w-8 shrink-0 text-right font-display text-2xl font-bold tabular-nums text-muted-foreground">{number ?? ''}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] leading-[22px]">{name}</span>
        <span className={cn('block truncate text-[13px] leading-4', going ? 'text-success' : 'text-muted-foreground')}>{notes.join(' · ')}</span>
      </span>
      <span className={picked ? 'font-display text-[17px] font-semibold text-primary' : 'text-[15px] text-muted-foreground'}>{where}</span>
    </button>
  );
}
