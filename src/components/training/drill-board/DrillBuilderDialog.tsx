import { lazy, Suspense } from 'react';

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import type { BuiltDrill } from './DrillBuilder';

// The builder and its ready-made drills load only when someone draws, not with every session plan.
const DrillBuilder = lazy(() => import('./DrillBuilder').then((module) => ({ default: module.DrillBuilder })));

interface DrillBuilderDialogProps {
  /** Null for a new drill. */
  drillId: string | null;
  onSaved: (drill: BuiltDrill) => void;
  onClose: () => void;
}

/** The builder over a session plan, so a plan that isn't saved yet stays as it is underneath. */
export function DrillBuilderDialog({ drillId, onSaved, onClose }: DrillBuilderDialogProps) {
  return (
    <Dialog open>
      <DialogContent
        className="h-[100dvh] max-h-[100dvh] w-screen max-w-none overflow-y-auto rounded-none p-4 sm:h-[96dvh] sm:w-[96vw] sm:max-w-7xl sm:rounded-xl [&>button:last-child]:hidden"
        // Only its own buttons close it: they ask before a drawing is lost.
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogTitle className="sr-only">Drill builder</DialogTitle>
        <DialogDescription className="sr-only">Draw a drill for this session.</DialogDescription>
        <Suspense fallback={<LoadingSpinner size="md" message="Opening the builder..." />}>
          <DrillBuilder drillId={drillId} leaveTo="Session plan" saveAs="Save and use" inDialog onSaved={onSaved} onLeave={onClose} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}
