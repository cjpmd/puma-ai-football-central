-- A player's date of birth, the coaches' comments and objectives, and why someone left are for the team's staff, the player and
-- their family. Row rules can't hide a column, and every family in the squad reads the rows, so nobody reads these columns
-- directly any more: player_details() hands them to the people they are for. Writing is unchanged.
-- Publish the website straight after: the version before this one asks for every column and is refused.

-- A new column on players is private until a migration adds it here.
REVOKE SELECT ON public.players FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, team_id, name, squad_number, type, availability, status, attributes, match_stats, kit_sizes, fun_stats, play_style, card_design_id, photo_url,
  performance_category_id, performance_summary, subscription_type, subscription_status, leave_date, parent_id, log_token,
  medical_conditions, medical_treatment, linking_code, parent_linking_code, parent_linking_code_expires_at, created_at, updated_at)
  ON public.players TO authenticated;
-- Signed out, no row is ever seen, but other tables' rules look here to say so.
GRANT SELECT (id, team_id, name) ON public.players TO anon;
-- Nothing uses this view, and it hands out the same columns.
DROP VIEW public.player_profiles;

CREATE FUNCTION public.player_details(p_players uuid[])
RETURNS TABLE (player_id uuid, date_of_birth date, comments jsonb, objectives jsonb, leave_comments text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH asked AS (SELECT p.id, p.team_id, p.date_of_birth, p.comments, p.objectives, p.leave_comments FROM public.players p WHERE p.id = ANY (p_players)),
  run AS (SELECT t.team_id FROM (SELECT DISTINCT asked.team_id FROM asked) t WHERE public.runs_team(t.team_id))
  SELECT a.id, a.date_of_birth, a.comments, a.objectives, CASE WHEN a.team_id IN (SELECT run.team_id FROM run) THEN a.leave_comments END
  FROM asked a WHERE a.team_id IN (SELECT run.team_id FROM run) OR public.is_linked_to_player(auth.uid(), a.id);
$$;
REVOKE ALL ON FUNCTION public.player_details(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_details(uuid[]) TO authenticated, service_role;
