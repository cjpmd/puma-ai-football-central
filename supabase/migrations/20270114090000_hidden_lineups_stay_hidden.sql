-- A line-up kept to the staff is now kept to them by the database too, not only by the screens. Before this, anyone with a place
-- in a team could read every line-up and picked squad by asking the database directly.

-- Who sees one event's line-up. Staff always do. For a match, the rest go by what the staff chose for it, or else the team's
-- settings; a parent who also plays is held to both, as in canSeeLineup() in src/lib/phone-rules.ts. Training groups are no line-up.
CREATE OR REPLACE FUNCTION public.sees_lineup(p_event uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE((
    SELECT public.runs_team(e.team_id)
      OR EXISTS (SELECT 1 FROM public.user_staff us JOIN public.team_staff ts ON ts.id = us.staff_id WHERE us.user_id = auth.uid() AND ts.team_id = e.team_id)
      OR ((w.parent OR w.player OR w.member) AND CASE
        WHEN e.event_type NOT IN ('match', 'fixture', 'friendly') THEN true
        WHEN NOT (w.parent OR w.player) THEN false
        WHEN e.lineup_shared IS NOT NULL THEN e.lineup_shared
        ELSE NOT (w.parent AND COALESCE(s.hide_formation_from_parents, true)) AND NOT (w.player AND COALESCE(s.hide_formation_from_players, true)) END)
    FROM public.events e
    LEFT JOIN public.team_privacy_settings s ON s.team_id = e.team_id
    CROSS JOIN LATERAL (SELECT COALESCE(bool_or(x.kind = 'parent'), false) AS parent, COALESCE(bool_or(x.kind = 'player'), false) AS player, count(*) > 0 AS member FROM (
      SELECT CASE WHEN ut.role IN ('team_parent', 'parent') THEN 'parent' WHEN ut.role IN ('team_player', 'player') THEN 'player' END AS kind
        FROM public.user_teams ut WHERE ut.user_id = auth.uid() AND ut.team_id = e.team_id
      UNION ALL
      SELECT CASE WHEN up.relationship = 'self' THEN 'player' ELSE 'parent' END
        FROM public.user_players up JOIN public.players p ON p.id = up.player_id
        WHERE up.user_id = auth.uid() AND (p.team_id = e.team_id OR EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.event_id = e.id AND c.status = 'agreed'))) x) w
    WHERE e.id = p_event), false);
$$;
REVOKE ALL ON FUNCTION public.sees_lineup(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sees_lineup(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can view event selections for their teams" ON public.event_selections;
DROP POLICY IF EXISTS "The team reads it" ON public.event_selections;
DROP POLICY IF EXISTS "Whoever may see the line-up reads it" ON public.event_selections;
CREATE POLICY "Whoever may see the line-up reads it" ON public.event_selections FOR SELECT TO authenticated USING (public.runs_team(team_id) OR public.sees_lineup(event_id));

-- The picked squad says who is playing, so it follows the line-up. A family always sees whether its own child is in it.
DROP POLICY IF EXISTS "Users can view squads for their teams" ON public.team_squads;
DROP POLICY IF EXISTS "Whoever may see the line-up sees who is picked" ON public.team_squads;
CREATE POLICY "Whoever may see the line-up sees who is picked" ON public.team_squads FOR SELECT TO authenticated
  USING (public.runs_team(team_id) OR public.sees_lineup(event_id) OR public.is_linked_to_player(auth.uid(), player_id));

-- What an event's teams are called, such as Reds and Blues, for calendars and results. Never who is in them.
CREATE OR REPLACE FUNCTION public.match_team_names(p_events uuid[]) RETURNS TABLE(event_id uuid, team_number integer, performance_category_id uuid, category_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH seen AS MATERIALIZED (SELECT e.id FROM public.events e WHERE e.id = ANY (p_events) AND (public.runs_team(e.team_id) OR public.sees_session(e.id)))
  SELECT DISTINCT ON (s.event_id, COALESCE(s.team_number, 1)) s.event_id, COALESCE(s.team_number, 1), s.performance_category_id, c.name::text
  FROM seen JOIN public.event_selections s ON s.event_id = seen.id LEFT JOIN public.performance_categories c ON c.id = s.performance_category_id
  ORDER BY s.event_id, COALESCE(s.team_number, 1), (c.id IS NULL), s.period_number;
$$;
REVOKE ALL ON FUNCTION public.match_team_names(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_team_names(uuid[]) TO authenticated, service_role;

-- One player's own part in line-ups of events that are over: their positions and minutes, and nobody else's. For the player,
-- their family and the staff.
CREATE OR REPLACE FUNCTION public.player_match_history(p_player uuid) RETURNS TABLE(event_id uuid, day date, start_time time, opponent text, event_type text, category_name text, "position" text, minutes integer, substitute boolean, captain boolean, player_of_match boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT e.id, e.date, e.start_time::time, e.opponent::text, e.event_type::text, c.name::text, y->>'position',
    COALESCE(NULLIF(CASE WHEN y->>'minutes' ~ '^\d{1,3}(\.\d+)?$' THEN round((y->>'minutes')::numeric)::integer END, 0), NULLIF(s.duration_minutes, 0), 90),
    COALESCE(y->>'isSubstitute' = 'true', false), COALESCE(s.captain_id = p_player, false), COALESCE(e.player_of_match_id = p_player, false)
  FROM public.event_selections s JOIN public.events e ON e.id = s.event_id LEFT JOIN public.performance_categories c ON c.id = s.performance_category_id
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(s.player_positions) = 'array' THEN s.player_positions ELSE '[]'::jsonb END) y
  WHERE p_player::text IN (y->>'playerId', y->>'player_id')
    AND (public.is_linked_to_player(auth.uid(), p_player) OR public.runs_team(s.team_id))
    AND e.date + COALESCE(e.end_time::time, time '23:59:59') <= (now() AT TIME ZONE 'Europe/London')
  ORDER BY e.date DESC, e.start_time DESC NULLS LAST, e.id, s.period_number LIMIT 400;
$$;
REVOKE ALL ON FUNCTION public.player_match_history(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.player_match_history(uuid) TO authenticated, service_role;
