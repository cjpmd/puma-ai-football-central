-- Who isn't fully available, for the head of academy: how far back they are, and when the physio looks again. Never what is wrong.
-- Injuries themselves stay with the physio and the family. Off until the academy's signed data protection assessment covers it.

ALTER TABLE public.academies ADD COLUMN availability_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled OR recovery_enabled OR checkins_enabled OR ai_drafts_enabled OR practice_enabled OR school_enabled OR mind_enabled OR early_years_enabled OR availability_enabled)
    OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

ALTER TABLE public.injury_record ADD COLUMN look_again_on date;
COMMENT ON COLUMN public.injury_record.look_again_on IS 'When the physio next looks at it. The head of academy can read this day, so it is kept apart from the family''s appointments.';

-- One line for each player with an injury open, however many they have. The stages are the same words for every injury, so a concussion can't be told from a sprain.
-- An administrator, a coach and a system administrator are refused: the head is the one who plans around it.
CREATE FUNCTION public.academy_availability(p_academy uuid)
RETURNS TABLE (player_id uuid, stage text, look_again_on date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.is_academy_member(p_academy, ARRAY['head_of_academy'])
    OR NOT EXISTS (SELECT 1 FROM public.academies a WHERE a.id = p_academy AND a.availability_enabled) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT i.player_id, CASE WHEN min(i.rtp_phase) >= 5 THEN 'full_training' WHEN min(i.rtp_phase) = 4 THEN 'part_training' ELSE 'not_training' END,
      min(i.look_again_on) FILTER (WHERE i.look_again_on >= current_date)
    FROM public.injury_record i JOIN public.players p ON p.id = i.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
    WHERE s.academy_id = p_academy AND i.resolved_at IS NULL
    GROUP BY i.player_id;
END;
$$;
REVOKE ALL ON FUNCTION public.academy_availability(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.academy_availability(uuid) TO authenticated, service_role;
