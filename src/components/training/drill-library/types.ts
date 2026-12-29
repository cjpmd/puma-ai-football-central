import type { DrillBoard } from '@/lib/drill-board';

export interface DrillTag {
  id: string;
  name: string;
  color: string | null;
}

export interface DrillMedia {
  id: string;
  file_url: string;
  file_name: string | null;
  file_type: string | null;
}

export interface DrillWithRelations {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number | null;
  difficulty_level: string | null;
  age_group: string | null;
  external_url: string | null;
  practice_design: string | null;
  how_to_play: string | null;
  coach_tips: string[] | null;
  player_tips: string[] | null;
  variations: string[] | null;
  equipment: string[] | null;
  created_by: string | null;
  /** Saved by the person looking. */
  mine: boolean;
  /** The drill drawn on the pitch, when a coach has made one. */
  board: DrillBoard | null;
  tags: DrillTag[];
  drill_media: DrillMedia[];
}
