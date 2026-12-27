-- Match minutes and season totals: the team's staff see the squad, a family sees its own player.
-- Step one of two. Apply this, publish the website, then apply 20270104100000_close_season_totals.sql.

-- 1. Who played, where and for how long. Anyone attached to the team could read the whole squad's, parents included.
DROP POLICY "Users can view player stats for their teams" ON public.event_player_stats;
CREATE POLICY "Staff see the squad and families see their own player" ON public.event_player_stats FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = event_player_stats.player_id AND up.user_id = (SELECT auth.uid()))
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id
      WHERE e.id = event_player_stats.event_id AND ut.user_id = (SELECT auth.uid())
        AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'))
  );

-- 2. Season totals join the details that only staff and family are given.
DROP FUNCTION public.player_details(uuid[]);
CREATE FUNCTION public.player_details(p_players uuid[])
RETURNS TABLE (player_id uuid, date_of_birth date, comments jsonb, objectives jsonb, leave_comments text, attributes jsonb, performance_summary jsonb, match_stats jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH asked AS (SELECT p.id, p.team_id, p.date_of_birth, p.comments, p.objectives, p.leave_comments, p.attributes, p.performance_summary, p.match_stats FROM public.players p WHERE p.id = ANY (p_players)),
  run AS (SELECT t.team_id FROM (SELECT DISTINCT asked.team_id FROM asked) t WHERE public.runs_team(t.team_id))
  SELECT a.id, a.date_of_birth, a.comments, a.objectives, CASE WHEN a.team_id IN (SELECT run.team_id FROM run) THEN a.leave_comments END, a.attributes, a.performance_summary, a.match_stats
  FROM asked a WHERE a.team_id IN (SELECT run.team_id FROM run) OR public.is_linked_to_player(auth.uid(), a.id);
$$;
REVOKE ALL ON FUNCTION public.player_details(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_details(uuid[]) TO authenticated, service_role;

-- 3. A team helper is not one of the people who read or change injuries, growth, training load and fitness tests.
CREATE OR REPLACE FUNCTION public.is_player_team_staff(p_player_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.players p JOIN public.user_teams ut ON ut.team_id = p.team_id
    WHERE p.id = p_player_id AND ut.user_id = auth.uid()
      AND ut.role = ANY (ARRAY['admin', 'manager', 'staff', 'coach', 'team_manager', 'team_assistant_manager', 'team_coach'])
  );
$$;

-- 4. The first clips table was open to every academy role, scouts included. Clips on goals replaced it. Stops if anything is in it.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.video_clip) THEN RAISE EXCEPTION 'video_clip has rows: move them to academy_goal_clips first'; END IF;
END $$;
DROP TABLE public.video_clip;
