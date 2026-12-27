import { type DrillBoard, STARTERS } from '@/lib/drill-board';
import { DrillStill } from './DrillStill';

/** Somewhere to begin: an empty area, or a drill to change. */
export function StarterPicker({ onPick }: { onPick: (board: DrillBoard, name: string) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {STARTERS.map((starter, index) => (
        <button key={starter.name} type="button" onClick={() => onPick(starter.board(), index === 0 ? '' : starter.name)} className="overflow-hidden rounded-xl border border-white/15 bg-white/[0.06] text-left transition-colors hover:bg-white/15">
          <DrillStill board={starter.board()} className="block aspect-[8/5] w-full bg-[#2a7340]" />
          <span className="block p-3">
            <span className="block font-semibold text-white">{starter.name}</span>
            <span className="block text-sm text-white/70">{starter.about}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
