import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { drillVideoUrl } from '@/lib/drill-video';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { Button } from '@/components/ui/button';
import { DrillPlayer } from '@/components/training/drill-board/DrillPlayer';
import { useNavigate } from '@/lib/router-compat';
import { DrillTagPill } from './DrillTagPill';
import { DrillWords, talkOf } from './DrillWords';
import type { DrillWithRelations } from './types';

interface DrillDetailModalProps {
  drill: DrillWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Offers the drill builder, to people who run a team. */
  canBuild?: boolean;
}

export function DrillDetailModal({ drill, open, onOpenChange, canBuild = false }: DrillDetailModalProps) {
  const navigate = useNavigate();
  const media = drill?.drill_media?.[0];

  const { data: videoUrl, isLoading: videoLoading, isError: videoError } = useQuery({
    queryKey: ['drill-video-url', drill?.id, media?.file_url],
    enabled: open && !!media?.file_url,
    staleTime: 5 * 60 * 1000,
    queryFn: () => drillVideoUrl(supabase, media!.file_url),
  });

  const talk = useMemo(() => (drill ? talkOf(drill) : undefined), [drill]);

  if (!drill) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">{drill.name}</DialogTitle>
          {drill.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2">
              {drill.tags.map((t) => (
                <DrillTagPill key={t.id} name={t.name} color={t.color} />
              ))}
            </div>
          )}
        </DialogHeader>

        <div className="space-y-5 pt-2">
          {drill.board ? <DrillPlayer key={drill.id} board={drill.board} autoPlay talk={talk} /> : null}
          {media && !videoError && (
            <div className="rounded-lg overflow-hidden bg-black/40 aspect-video flex items-center justify-center">
              {videoLoading || !videoUrl ? (
                <LoadingSpinner size="md" message="Loading video..." />
              ) : (
                <video src={videoUrl} controls className="w-full h-full" />
              )}
            </div>
          )}

          <DrillWords drill={drill} />
          {/^https?:\/\//i.test(drill.external_url ?? '') ? (
            <a href={drill.external_url!} target="_blank" rel="noreferrer" className="inline-block py-2 text-[15px] font-medium text-white underline underline-offset-4">
              Open the link
            </a>
          ) : null}
          {canBuild ? (
            <Button variant="outline" className="h-11" onClick={() => navigate(`/drill-builder?drill=${drill.id}`)}>
              {!drill.board ? 'Draw this drill' : drill.mine ? 'Change this drill' : 'Make my own version'}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
