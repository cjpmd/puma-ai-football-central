import { useState, type ReactNode } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { problemText } from '@/lib/academy/rules';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-lg bg-card p-4 text-card-foreground sm:p-5', className)}>
      {title || action ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title ? <h2 className="font-display text-[22px] font-bold uppercase leading-7">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function PageTitle({ title, detail, action }: { title: string; detail?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[32px] uppercase leading-9 sm:text-[40px] sm:leading-[46px]">{title}</h1>
        {detail ? <p className="mt-0.5 text-[15px] leading-5 text-muted-foreground">{detail}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2">{action}</div> : null}
    </header>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-sm text-muted-foreground">{children}</p>;

/** A failed read says so and offers another go. It is never drawn as an empty list. */
export function LoadProblem({ error, retry }: { error: unknown; retry: () => void }) {
  const denied = problemText(error) === problemText({ message: 'not_allowed' });
  return (
    <div role="alert" className="rounded-xl bg-destructive/15 p-4">
      <p className="font-medium">{denied ? "You don't have access to this." : "This couldn't be loaded."}</p>
      {denied ? null : (
        <Button variant="outline" size="sm" className="mt-3" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

interface Read<T> {
  data: T | undefined;
  error: unknown;
  isPending: boolean;
  refetch: () => unknown;
}
export function Loaded<T>({ read, children }: { read: Read<T>; children: (data: T) => ReactNode }) {
  if (read.data !== undefined) return <>{children(read.data)}</>;
  if (read.error) return <LoadProblem error={read.error} retry={() => void read.refetch()} />;
  return (
    <div aria-label="Loading" className="space-y-3">
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

/** Runs a change, says how it went, and reads the screen's data again. Returns whether it was saved. */
export function useSave() {
  const client = useQueryClient();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const save = async (work: () => Promise<unknown>, done: string, refresh: QueryKey = ['academy']): Promise<boolean> => {
    setSaving(true);
    try {
      await work();
      toast({ title: done });
      await client.invalidateQueries({ queryKey: refresh });
      // The family's dashboard counts what is waiting here.
      void client.invalidateQueries({ queryKey: ['family'] });
      return true;
    } catch (error) {
      logger.error('Academy change failed:', error);
      toast({ title: 'Not saved', description: problemText(error), variant: 'destructive' });
      return false;
    } finally {
      setSaving(false);
    }
  };
  return { save, saving };
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="block">{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const control = 'h-11 w-full rounded-md border border-input bg-background px-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
export function Choice({ id, value, onChange, options, placeholder }: { id: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; placeholder?: string }) {
  return (
    <select id={id} className={control} value={value} onChange={(event) => onChange(event.target.value)}>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function Sheet({ title, detail, onClose, children }: { title: string; detail?: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="px-9 sm:pl-0">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={detail ? '' : 'sr-only'}>{detail ?? title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export function Tag({ tone = 'plain', children }: { tone?: 'plain' | 'good' | 'warn' | 'bad'; children: ReactNode }) {
  const tones = { plain: 'bg-secondary text-secondary-foreground', good: 'bg-success/15 text-success', warn: 'bg-warning/15 text-warning', bad: 'bg-destructive/15 text-destructive' };
  return <span className={cn('inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}
