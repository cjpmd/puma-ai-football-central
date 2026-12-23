import { Search } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { DrillTag } from './types';

interface DrillFinderProps {
  subjects: DrillTag[];
  search: string;
  onSearch: (text: string) => void;
  subject: string | null;
  onSubject: (id: string | null) => void;
}

/** Search, and the library's subjects on one line that scrolls sideways, however many there are. */
export function DrillFinder({ subjects, search, onSearch, subject, onSubject }: DrillFinderProps) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" aria-hidden="true" />
        <Input type="search" aria-label="Search drills" placeholder="Search drills" value={search} onChange={(event) => onSearch(event.target.value)} className="h-11 pl-10" />
      </div>
      {subjects.length > 0 && (
        <div role="group" aria-label="Subject" className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: null, name: 'All' }, ...subjects].map((entry) => {
            const on = subject === entry.id;
            return (
              <button
                key={entry.id ?? 'all'}
                type="button"
                aria-pressed={on}
                onClick={() => onSubject(on ? null : entry.id)}
                className={cn('min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors', on ? 'bg-primary font-semibold text-primary-foreground' : 'bg-white/10 text-white hover:bg-white/15')}
              >
                {entry.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
