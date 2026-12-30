import { Check, Plus } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { DrillStill } from '@/components/training/drill-board/DrillStill';
import { DrillFinder } from './DrillFinder';
import { findDrills, subjectsOf, useDrillLibrary } from './useDrillLibrary';

interface DrillPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  picked: { id: string; name: string }[];
  onPicked: (drills: { id: string; name: string }[]) => void;
}

/** The drill library over the form that needs it: click to add, click again to take out. */
export function DrillPicker({ open, onOpenChange, picked, onPicked }: DrillPickerProps) {
  const { data: drills = [], isLoading, isError } = useDrillLibrary(open);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState<string | null>(null);
  const [mineOnly, setMineOnly] = useState(false);
  const shown = findDrills(drills, search, subject, mineOnly);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>Add drills</DialogTitle>
          <DialogDescription>{picked.length === 0 ? 'Choose from the library.' : `${picked.length} chosen.`}</DialogDescription>
        </DialogHeader>
        <DrillFinder subjects={subjectsOf(drills)} search={search} onSearch={setSearch} subject={subject} onSubject={setSubject} mine={drills.some((drill) => drill.mine) ? { on: mineOnly, onChange: setMineOnly } : undefined} />
        <div className="-mx-2 min-h-[12rem] flex-1 overflow-y-auto">
          {isLoading ? <LoadingSpinner size="md" message="Loading drills..." /> : null}
          {!isLoading && shown.length === 0 ? <p className="px-2 py-6 text-muted-foreground">{isError ? "The drills couldn't be loaded. Close this and try again." : 'No drill matches that search.'}</p> : null}
          {shown.map((drill) => {
            const on = picked.some((one) => one.id === drill.id);
            return (
              <button
                key={drill.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onPicked(on ? picked.filter((one) => one.id !== drill.id) : [...picked, { id: drill.id, name: drill.name }])}
                className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-white/10"
              >
                {drill.board ? <DrillStill board={drill.board} className="h-12 w-[4.5rem] shrink-0 rounded bg-[#2a7340]" /> : null}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-white">{drill.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">{[...(drill.mine ? ['My drill'] : []), ...drill.tags.map((tag) => tag.name)].join(', ')}</span>
                </span>
                {on ? <Check className="h-5 w-5 shrink-0 text-success" aria-hidden="true" /> : <Plus className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <Button className="h-11" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      </DialogContent>
    </Dialog>
  );
}
