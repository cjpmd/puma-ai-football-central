import { ExternalLink } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { fromRow, isGathering, linkLabel, linkSite, raisedWords } from '@/lib/gatherings';
import type { DatabaseEvent } from '@/types/event';

/** What a social or a fundraiser costs, how the money is going, and the way to pay. Nothing for any other event. */
export function GatheringNote({ event, details = false, className }: { event: DatabaseEvent; /** With the words written about it, where nothing else shows them. */ details?: boolean; className?: string }) {
  if (!isGathering(event.event_type)) return null;
  const { cost, link, raisingFor, target, raised } = fromRow(event);
  const progress = raisedWords({ target, raised });
  const about = details ? [event.description, event.notes].map((words) => words?.trim()).filter(Boolean).join('\n') : '';
  if (!cost && !link && !raisingFor && !progress && !about) return null;
  return (
    <div className={className}>
      {about ? <p className="line-clamp-3 whitespace-pre-line text-[15px] leading-5 text-muted-foreground">{about}</p> : null}
      {raisingFor ? <p className="text-[15px] leading-5 text-foreground"><span className="text-muted-foreground">Raising money for </span>{raisingFor}</p> : null}
      {progress ? <p className="text-[15px] font-semibold leading-5 text-foreground">{progress}</p> : null}
      {target !== null && raised !== null ? (
        <div aria-hidden className="my-1.5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-success" style={{ width: `${Math.min(100, (raised / target) * 100)}%` }} /></div>
      ) : null}
      {cost ? <p className="text-[15px] leading-5 text-foreground"><span className="text-muted-foreground">Cost </span>{cost}</p> : null}
      {link ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">
          <Button asChild size="sm" variant="outline">
            <a href={link} target="_blank" rel="noopener noreferrer">{linkLabel(event.event_type)}<ExternalLink /></a>
          </Button>
          <span className="min-w-0 break-all text-sm text-muted-foreground">{linkSite(link)}</span>
        </div>
      ) : null}
    </div>
  );
}
