-- An analyst works with numbers and clips, so the role no longer opens everything a coach reads: notes, reviews, school, mind skills, food, next season
-- and first-team steps are closed to it. It keeps the squad list, playing time, growth, load, tests, ages, goals (to hang a clip on) and clips.
CREATE OR REPLACE FUNCTION public.coaches_academy_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.academy_squads s
    WHERE s.team_id = p_team AND (
      public.is_global_admin(auth.uid())
      OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_admin', 'academy_coach', 'academy_staff'])
      OR EXISTS (
        SELECT 1 FROM public.user_teams ut
        WHERE ut.team_id = s.team_id AND ut.user_id = auth.uid()
          AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
      )
    )
  );
$$;

-- Coaches the squad, or is its analyst.
CREATE FUNCTION public.studies_academy_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.coaches_academy_team(p_team)
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['analyst']));
$$;
CREATE FUNCTION public.studies_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.studies_academy_team(p.team_id));
$$;
REVOKE ALL ON FUNCTION public.studies_academy_team(uuid), public.studies_academy_player(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.studies_academy_team(uuid), public.studies_academy_player(uuid) TO authenticated;

-- The same functions as they stand, asking the wider question. Rewritten in place so that a later version of any of them isn't undone here.
DO $$
DECLARE
  v_name text;
  v_was text;
  v_now text;
BEGIN
  FOREACH v_name IN ARRAY ARRAY['academy_players', 'academy_playing_time', 'academy_growth_list', 'academy_load', 'academy_tests', 'academy_ages', 'save_academy_tests'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT v_was FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = v_name;
    v_now := replace(replace(v_was, 'public.coaches_academy_team(', 'public.studies_academy_team('), 'public.coaches_academy_player(', 'public.studies_academy_player(');
    IF v_now = v_was THEN RAISE EXCEPTION '% no longer asks who coaches the squad: look at it before applying this', v_name; END IF;
    EXECUTE v_now;
  END LOOP;
END $$;

CREATE POLICY academy_goals_analyst ON public.academy_goals FOR SELECT TO authenticated USING (public.studies_academy_player(player_id));
CREATE POLICY academy_goal_clips_analyst ON public.academy_goal_clips FOR ALL TO authenticated
  USING (public.studies_academy_player(player_id)) WITH CHECK (public.studies_academy_player(player_id));
