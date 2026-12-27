import { type ReactNode, useState } from 'react';

import { type DrillBoard, emptyBoard, playerCount } from '@/lib/drill-board';
import { AGE_BANDS, agesOf, FORMATS, STARTER_DRILLS, type StarterDrill, TOPICS } from '@/lib/drill-starters';
import { DrillStill } from './DrillStill';

// Drawn once: thirty drawings are rebuilt every time a filter is touched otherwise.
let drawn: { drill: StarterDrill; board: DrillBoard }[] | null = null;
const library = () => (drawn ??= STARTER_DRILLS.map((drill) => ({ drill, board: drill.board() })));

function Filter({ name, value, onChange, children }: { name: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="block min-w-0 flex-1 space-y-1 text-sm text-white/80 sm:max-w-56">
      <span>{name}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-11 w-full rounded-lg border border-white/15 bg-[#1e1730] px-3 text-base text-white">
        {children}
      </select>
    </label>
  );
}

const card = 'overflow-hidden rounded-xl border border-white/15 bg-white/[0.06] text-left transition-colors hover:bg-white/15';

/** Somewhere to begin: an empty area, or a ready-made drill to change. */
export function StarterPicker({ onPick }: { onPick: (board: DrillBoard, drill: StarterDrill | null) => void }) {
  const [topic, setTopic] = useState('');
  const [age, setAge] = useState('');
  const [format, setFormat] = useState('');
  const band = AGE_BANDS.find((one) => one.name === age);
  const shown = library().filter(({ drill }) => (!topic || drill.topic === topic) && (!format || (drill.formats as string[]).includes(format)) && (!band || (drill.ages[0] <= band.to && drill.ages[1] >= band.from)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Filter name="Age" value={age} onChange={setAge}>
          <option value="">Any age</option>
          {AGE_BANDS.map((one) => <option key={one.name}>{one.name}</option>)}
        </Filter>
        <Filter name="Game" value={format} onChange={setFormat}>
          <option value="">Any size</option>
          {FORMATS.map((one) => <option key={one}>{one}</option>)}
        </Filter>
        <Filter name="Subject" value={topic} onChange={setTopic}>
          <option value="">Any subject</option>
          {TOPICS.map((one) => <option key={one}>{one}</option>)}
        </Filter>
      </div>
      <p className="text-sm text-white/75" aria-live="polite">{shown.length === 0 ? 'No drill matches all three. Try taking one off.' : `${shown.length} ${shown.length === 1 ? 'drill' : 'drills'}`}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <button type="button" onClick={() => onPick(emptyBoard(), null)} className={card}>
          <DrillStill board={emptyBoard()} className="block aspect-[8/5] w-full bg-[#2a7340]" />
          <span className="block p-3">
            <span className="block font-semibold text-white">Blank area</span>
            <span className="block text-sm text-white/70">Draw your own</span>
          </span>
        </button>
        {shown.map(({ drill, board }) => (
          <button key={drill.name} type="button" onClick={() => onPick(board, drill)} className={card}>
            <DrillStill board={board} className="block aspect-[8/5] w-full bg-[#2a7340]" />
            <span className="block space-y-1 p-3">
              <span className="block font-semibold text-white">{drill.name}</span>
              <span className="block text-sm text-white/70">{agesOf(drill)}, {playerCount(board)} players, {drill.minutes} min</span>
              <span className="block text-sm text-white/85">{drill.words.description}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
