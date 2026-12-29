import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { readBoard } from '@/lib/drill-board-schema';
import { supabase } from '@/integrations/supabase/client';
import type { DrillTag, DrillWithRelations } from './types';

/** The drills this person may see, read once for the library and for every form that picks from it. */
export function useDrillLibrary(enabled = true) {
  const { user } = useAuth();
  const me = user?.id;
  return useQuery({
    queryKey: ['drill-library-browser'],
    enabled,
    select: useCallback((drills: Omit<DrillWithRelations, 'mine'>[]): DrillWithRelations[] => drills.map((drill) => ({ ...drill, mine: !!me && drill.created_by === me })), [me]),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('drills')
        .select(`
          id, name, description, duration_minutes, difficulty_level, age_group, external_url, practice_design, how_to_play,
          coach_tips, player_tips, variations, equipment, board, created_by,
          drill_tag_assignments(drill_tags(id, name, color)),
          drill_media(id, file_url, file_name, file_type)
        `)
        .is('archived_at', null)
        .order('name');
      if (error) throw error;
      return (data || []).map((d: any): Omit<DrillWithRelations, 'mine'> => ({
        id: d.id,
        name: d.name,
        description: d.description,
        duration_minutes: d.duration_minutes,
        difficulty_level: d.difficulty_level,
        age_group: d.age_group,
        external_url: d.external_url,
        practice_design: d.practice_design,
        how_to_play: d.how_to_play,
        coach_tips: d.coach_tips,
        player_tips: d.player_tips,
        variations: d.variations,
        equipment: d.equipment,
        created_by: d.created_by,
        board: readBoard(d.board),
        drill_media: d.drill_media || [],
        tags: (d.drill_tag_assignments || []).map((a: any) => a.drill_tags).filter(Boolean) as DrillTag[],
      }))
        // Drills with a drawing first: they are the ones that can be watched.
        .sort((a, b) => Number(!!b.board) - Number(!!a.board));
    },
  });
}

/** Every subject in the library, by name. */
export function subjectsOf(drills: readonly DrillWithRelations[]): DrillTag[] {
  return [...new Map(drills.flatMap((drill) => drill.tags).map((tag) => [tag.id, tag])).values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The drills a search, a subject and "My drills" leave: every word typed has to be in the name, the description or a subject. */
export function findDrills(drills: readonly DrillWithRelations[], search: string, subject: string | null, mineOnly = false): DrillWithRelations[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return drills.filter((drill) => {
    if (mineOnly && !drill.mine) return false;
    if (subject && !drill.tags.some((tag) => tag.id === subject)) return false;
    const about = `${drill.name} ${drill.description ?? ''} ${drill.tags.map((tag) => tag.name).join(' ')}`.toLowerCase();
    return words.every((word) => about.includes(word));
  });
}
