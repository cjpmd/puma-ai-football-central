import { useMemo } from 'react';

import { Marks } from '@/components/training/drill-board/BoardScene';
import { type DrillBoard, spotsAfter } from '@/lib/drill-board';
import { cameraFor, dotMarks, pitchMarks } from '@/lib/drill-scene';

/** A small picture of a tactic, two moves in, where its shape shows. Decoration: the name is beside it. */
export function TacticStill({ board, className = '' }: { board: DrillBoard; className?: string }) {
  const { box, marks } = useMemo(() => {
    const camera = cameraFor(board, 0);
    return { box: camera.box, marks: [...pitchMarks(board, camera), ...dotMarks(board, camera, spotsAfter(board, Math.min(2, board.steps.length)))] };
  }, [board]);
  return <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} aria-hidden="true" className={`block w-full bg-[#2a7340] ${className}`}><Marks marks={marks} /></svg>;
}
