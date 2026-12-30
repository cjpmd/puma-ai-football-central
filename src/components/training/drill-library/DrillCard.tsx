import { useState } from 'react';
import { pressable } from '@/lib/pressable';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Package, Video } from 'lucide-react';
import { DrillPreview } from '@/components/training/drill-board/DrillPreview';
import { movesAllowed } from '@/components/training/drill-board/usePlayback';
import { DrillTagPill } from './DrillTagPill';
import { drillFacts, factLine } from './DrillWords';
import type { DrillWithRelations } from './types';

interface DrillCardProps {
  drill: DrillWithRelations;
  onClick: () => void;
}

export function DrillCard({ drill, onClick }: DrillCardProps) {
  const [over, setOver] = useState(false);
  const facts = drillFacts(drill);
  const bring = (drill.equipment ?? []).join(' · ');
  const hasVideo = (drill.drill_media?.length ?? 0) > 0;

  return (
    <Card
      {...pressable(onClick)}
      onPointerEnter={(event) => setOver(event.pointerType === 'mouse' && movesAllowed())}
      onPointerLeave={() => setOver(false)}
      className="cursor-pointer overflow-hidden hover:bg-white/[0.09] transition-colors"
    >
      {drill.board ? <DrillPreview board={drill.board} over={over} /> : null}
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{drill.name}</CardTitle>
        {facts.length > 0 ? <p className="text-sm text-white/85">{factLine(facts)}</p> : null}
        {drill.description && (
          <p className="text-sm text-muted-foreground line-clamp-2">{drill.description}</p>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {(drill.mine || drill.tags.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {drill.mine ? <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">My drill</span> : null}
            {drill.tags.map((t) => (
              <DrillTagPill key={t.id} name={t.name} color={t.color} />
            ))}
          </div>
        )}
        {bring ? (
          <p className="flex gap-1.5 text-sm text-muted-foreground">
            <Package className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="line-clamp-2"><span className="sr-only">You need: </span>{bring}</span>
          </p>
        ) : null}
        {hasVideo ? (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Video className="h-4 w-4" aria-hidden="true" />
            Video
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
