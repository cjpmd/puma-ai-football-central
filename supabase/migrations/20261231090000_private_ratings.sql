-- Coaches' ratings of a player, how they have changed, and the training and injury summary are for the team's staff, the player
-- and their family, like the coaches' words in 20261230090000. Publish the website straight after: the version before asks for the ratings directly.
REVOKE SELECT (attributes, performance_summary) ON public.players FROM authenticated;

DROP FUNCTION public.player_details(uuid[]);
CREATE FUNCTION public.player_details(p_players uuid[])
RETURNS TABLE (player_id uuid, date_of_birth date, comments jsonb, objectives jsonb, leave_comments text, attributes jsonb, performance_summary jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH asked AS (SELECT p.id, p.team_id, p.date_of_birth, p.comments, p.objectives, p.leave_comments, p.attributes, p.performance_summary FROM public.players p WHERE p.id = ANY (p_players)),
  run AS (SELECT t.team_id FROM (SELECT DISTINCT asked.team_id FROM asked) t WHERE public.runs_team(t.team_id))
  SELECT a.id, a.date_of_birth, a.comments, a.objectives, CASE WHEN a.team_id IN (SELECT run.team_id FROM run) THEN a.leave_comments END, a.attributes, a.performance_summary
  FROM asked a WHERE a.team_id IN (SELECT run.team_id FROM run) OR public.is_linked_to_player(auth.uid(), a.id);
$$;
REVOKE ALL ON FUNCTION public.player_details(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_details(uuid[]) TO authenticated, service_role;

DROP POLICY "Users can view attribute history for their team players" ON public.player_attribute_history;
CREATE POLICY "Staff and family can view attribute history" ON public.player_attribute_history FOR SELECT TO authenticated
  USING (public.runs_player_team(player_id) OR public.is_linked_to_player(auth.uid(), player_id));
