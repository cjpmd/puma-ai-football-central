import { localDay } from '@/lib/academy/rules';
import { qualificationLines, type Qualification, type QualificationState } from '@/lib/qualifications';
import { cn } from '@/lib/utils';

export const qualificationTone: Record<QualificationState, string> = { ok: 'text-muted-foreground', soon: 'text-warning', over: 'text-destructive' };

/** What one person has added about themselves. Nothing is drawn for someone who has added nothing. */
export function QualificationList({ items, name }: { items: readonly Qualification[] | undefined; name: string }) {
  if (!items?.length) return null;
  return (
    <ul aria-label={`${name}'s qualifications`} className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
      {qualificationLines(items, localDay()).map((line) => (
        <li key={line.id}>
          <span className="block font-medium [overflow-wrap:anywhere]">{line.title}</span>
          <span className="block text-muted-foreground [overflow-wrap:anywhere]">{line.detail}</span>
          {line.when ? <span className={cn('block', qualificationTone[line.state])}>{line.when}</span> : null}
        </li>
      ))}
    </ul>
  );
}
