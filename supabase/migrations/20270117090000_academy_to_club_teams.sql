-- A way up from the academy to the club's own teams, such as a first team that isn't one of the academy's squads.
--   * The head of academy opens it, team by team, and says the youngest age group that can go. Without it nobody outside the academy learns who is in it.
--   * That team's coach then asks for a player as another squad would. Leading the academy is what it takes to agree, not coaching the player's squad:
--     the child leaves the academy's care for the day.
--   * It goes one way. An academy squad still can't call up a player from the club's other teams.
CREATE TABLE public.academy_pathway_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  youngest smallint NOT NULL DEFAULT 16 CHECK (youngest BETWEEN 5 AND 21),
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academy_id, team_id)
);
CREATE INDEX academy_pathway_teams_team ON public.academy_pathway_teams (team_id);
ALTER TABLE public.academy_pathway_teams ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_pathway_teams FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_pathway_teams TO service_role;
COMMENT ON COLUMN public.academy_pathway_teams.youngest IS 'The youngest age group whose players can be called up: 16 for under 16.';

-- "U16", "Under 16s" or "16s". A year of birth ("2010s") or a word ("Seniors") is not an age.
CREATE FUNCTION public.under_age(p_group text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT (regexp_match(p_group, '^\s*(?:u|under)?[\s-]*(\d{1,2})(?!\d)', 'i'))[1]::integer $$;
CREATE FUNCTION public.club_has_team(p_club uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.teams t WHERE t.id = p_team AND t.club_id = p_club) OR EXISTS (SELECT 1 FROM public.club_teams c WHERE c.club_id = p_club AND c.team_id = p_team);
$$;
-- The academy a player would be going up from, when the way is open for them. Null when it isn't, or when both teams are the academy's.
CREATE FUNCTION public.goes_up_from(p_player uuid, p_team uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT w.academy_id
  FROM public.players p JOIN public.teams own ON own.id = p.team_id JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
    LEFT JOIN public.academy_rulebooks r ON r.framework = a.framework
    JOIN public.academy_pathway_teams w ON w.academy_id = s.academy_id AND w.team_id = p_team JOIN public.teams t ON t.id = p_team
    CROSS JOIN LATERAL (SELECT COALESCE(public.academy_age_on(p.date_of_birth, current_date, COALESCE(r.year_starts, 1)), public.under_age(own.age_group)) AS age) x
  WHERE p.id = p_player AND public.club_has_team(a.club_id, p_team) AND NOT EXISTS (SELECT 1 FROM public.academy_squads y WHERE y.team_id = p_team)
    -- Up, never down: a team with an age of its own takes nobody older.
    AND x.age >= w.youngest AND x.age <= COALESCE(public.under_age(t.age_group), x.age);
$$;
CREATE FUNCTION public.may_be_called_up(p_player uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.same_academy(p.team_id, p_team)) OR public.goes_up_from(p_player, p_team) IS NOT NULL;
$$;
-- Whether the signed-in person can let a player go to a team: their squad's coach within the academy, whoever leads the academy beyond it.
CREATE FUNCTION public.lets_player_go(p_player uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = p_player AND CASE WHEN public.same_academy(p.team_id, p_team) THEN public.runs_team(p.team_id)
    ELSE public.is_academy_member(s.academy_id, ARRAY['head_of_academy', 'academy_admin']) END);
$$;

CREATE FUNCTION public.set_pathway_team(p_academy uuid, p_team uuid, p_on boolean, p_youngest integer DEFAULT 16)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin']) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT p_on THEN
    DELETE FROM public.academy_pathway_teams WHERE academy_id = p_academy AND team_id = p_team;
    DELETE FROM public.player_other_squads o USING public.players p, public.academy_squads s WHERE o.team_id = p_team AND p.id = o.player_id AND s.team_id = p.team_id AND s.academy_id = p_academy;
    -- What is agreed stands until somebody calls it off. What is only asked for goes.
    DELETE FROM public.player_call_ups c USING public.players p, public.academy_squads s WHERE c.team_id = p_team AND c.status = 'asked' AND p.id = c.player_id AND s.team_id = p.team_id AND s.academy_id = p_academy;
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.academies a WHERE a.id = p_academy AND public.club_has_team(a.club_id, p_team)) THEN RAISE EXCEPTION 'squad_not_in_club' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team) THEN RAISE EXCEPTION 'pathway_own_squad' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.academy_pathway_teams (academy_id, team_id, youngest, added_by) VALUES (p_academy, p_team, COALESCE(p_youngest, 16), auth.uid())
  ON CONFLICT (academy_id, team_id) DO UPDATE SET youngest = EXCLUDED.youngest, added_by = EXCLUDED.added_by;
END $$;
-- For the academy's own people: which teams, from what age, and who coaches them.
CREATE FUNCTION public.academy_pathway_list(p_academy uuid)
RETURNS TABLE(team_id uuid, team_name text, age_group text, youngest integer, coaches text[]) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT t.id, t.name, t.age_group, w.youngest::integer, ARRAY(SELECT DISTINCT COALESCE(NULLIF(btrim(p.name), ''), 'A coach') FROM public.user_teams u JOIN public.profiles p ON p.id = u.user_id
    WHERE u.team_id = t.id AND NOT u.through_academy AND u.role IN ('team_manager', 'team_assistant_manager', 'team_coach') ORDER BY 1)
  FROM public.academy_pathway_teams w JOIN public.teams t ON t.id = w.team_id
  WHERE w.academy_id = p_academy AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = t.id)
    AND (public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin', 'academy_coach']) OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.academy_id = p_academy AND public.runs_team(s.team_id)))
  ORDER BY t.name, t.id;
$$;
-- For a club team's coach: the academies whose players theirs can call up.
CREATE FUNCTION public.my_pathway_teams()
RETURNS TABLE(team_id uuid, academy_name text, youngest integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT w.team_id, a.name, w.youngest::integer FROM public.academy_pathway_teams w JOIN public.academies a ON a.id = w.academy_id
  WHERE auth.uid() IS NOT NULL AND public.runs_team(w.team_id) AND public.club_has_team(a.club_id, w.team_id) AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = w.team_id) ORDER BY a.name, w.team_id;
$$;

-- The call-up functions of 20270112100000, widened from "the same academy" to the way up.
CREATE OR REPLACE FUNCTION public.available_to_squad(p_player uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.player_other_squads o JOIN public.players p ON p.id = o.player_id WHERE o.player_id = p_player AND o.team_id = p_team
    AND (o.until IS NULL OR o.until >= current_date) AND public.may_be_called_up(p.id, p_team));
$$;
CREATE OR REPLACE FUNCTION public.set_other_squad(p_player uuid, p_team uuid, p_on boolean, p_until date DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_own uuid; v_academy uuid;
BEGIN
  SELECT p.team_id INTO v_own FROM public.players p WHERE p.id = p_player AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive');
  SELECT s.academy_id INTO v_academy FROM public.academy_squads s WHERE s.team_id = v_own;
  IF v_academy IS NULL OR NOT public.is_academy_head(v_academy) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT p_on THEN DELETE FROM public.player_other_squads WHERE player_id = p_player AND team_id = p_team; RETURN; END IF;
  IF p_team = v_own THEN RAISE EXCEPTION 'call_up_own_squad' USING ERRCODE = '22023'; END IF;
  IF NOT public.may_be_called_up(p_player, p_team) THEN RAISE EXCEPTION 'call_up_other_academy' USING ERRCODE = '42501'; END IF;
  IF p_until < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.player_other_squads (player_id, team_id, until, added_by) VALUES (p_player, p_team, p_until, auth.uid())
  ON CONFLICT (player_id, team_id) DO UPDATE SET until = EXCLUDED.until, added_by = EXCLUDED.added_by;
END $$;
CREATE OR REPLACE FUNCTION public.call_up(p_player uuid, p_event uuid DEFAULT NULL, p_trip uuid DEFAULT NULL, p_note text DEFAULT NULL)
RETURNS TABLE(id uuid, status text) LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
#variable_conflict use_column
DECLARE v_team uuid; v_day date; v_type text; v_own uuid; v_status text; v_id uuid; v_runs boolean;
BEGIN
  IF num_nonnulls(p_event, p_trip) <> 1 THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_event IS NOT NULL THEN SELECT e.team_id, e.date, e.event_type INTO v_team, v_day, v_type FROM public.events e WHERE e.id = p_event; v_runs := public.runs_team(v_team);
  ELSE SELECT t.team_id, t.ends_on, 'trip' INTO v_team, v_day, v_type FROM public.team_trips t WHERE t.id = p_trip AND t.status <> 'cancelled'; v_runs := public.runs_team_trips(v_team); END IF;
  SELECT p.team_id INTO v_own FROM public.players p WHERE p.id = p_player AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive');
  IF auth.uid() IS NULL OR v_team IS NULL OR v_own IS NULL OR NOT v_runs THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF v_own = v_team THEN RAISE EXCEPTION 'call_up_own_squad' USING ERRCODE = '22023'; END IF;
  IF NOT public.may_be_called_up(p_player, v_team) THEN RAISE EXCEPTION 'call_up_other_academy' USING ERRCODE = '42501'; END IF;
  IF v_day < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  IF v_type NOT IN ('training', 'social', 'trip') AND public.play_down_missing(p_player, v_team, v_day) THEN RAISE EXCEPTION 'call_up_play_down' USING ERRCODE = '22023'; END IF;
  v_status := CASE WHEN public.available_to_squad(p_player, v_team) OR public.lets_player_go(p_player, v_team) THEN 'agreed' ELSE 'asked' END;
  INSERT INTO public.player_call_ups AS c (player_id, team_id, event_id, trip_id, status, asked_by, asked_by_name, note, answered_by_name, answered_at)
  VALUES (p_player, v_team, p_event, p_trip, v_status, auth.uid(), public.my_shown_name(), NULLIF(btrim(p_note), ''),
    CASE WHEN v_status = 'agreed' THEN public.my_shown_name() END, CASE WHEN v_status = 'agreed' THEN now() END)
  ON CONFLICT DO NOTHING RETURNING c.id INTO v_id;
  IF v_id IS NULL THEN
    UPDATE public.player_call_ups c SET status = v_status, asked_by = auth.uid(), asked_by_name = public.my_shown_name(), asked_at = now(), note = NULLIF(btrim(p_note), ''), answer_note = NULL,
      answered_by_name = CASE WHEN v_status = 'agreed' THEN public.my_shown_name() END, answered_at = CASE WHEN v_status = 'agreed' THEN now() END
    WHERE c.player_id = p_player AND (c.event_id = p_event OR c.trip_id = p_trip) AND c.status <> 'agreed' RETURNING c.id INTO v_id;
    -- Pressed twice, or already agreed.
    IF v_id IS NULL THEN RETURN QUERY SELECT c.id, c.status FROM public.player_call_ups c WHERE c.player_id = p_player AND (c.event_id = p_event OR c.trip_id = p_trip); RETURN; END IF;
  END IF;
  IF v_status = 'agreed' THEN PERFORM public.seat_call_up(v_id); END IF;
  RETURN QUERY SELECT v_id, v_status;
END $$;
CREATE OR REPLACE FUNCTION public.answer_call_up(p_id uuid, p_agree boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.player_call_ups; v_day date; v_type text;
BEGIN
  SELECT * INTO c FROM public.player_call_ups x WHERE x.id = p_id FOR UPDATE;
  IF c.id IS NULL OR NOT public.lets_player_go(c.player_id, c.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF c.status <> 'asked' THEN RAISE EXCEPTION 'call_up_answered' USING ERRCODE = '22023'; END IF;
  SELECT COALESCE(e.date, t.ends_on), COALESCE(e.event_type, 'trip') INTO v_day, v_type FROM (SELECT 1) one LEFT JOIN public.events e ON e.id = c.event_id LEFT JOIN public.team_trips t ON t.id = c.trip_id;
  -- The way up may have closed, or the player changed, since it was asked.
  IF p_agree AND NOT public.may_be_called_up(c.player_id, c.team_id) THEN RAISE EXCEPTION 'call_up_other_academy' USING ERRCODE = '42501'; END IF;
  IF p_agree AND v_day < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  IF p_agree AND v_type NOT IN ('training', 'social', 'trip') AND public.play_down_missing(c.player_id, c.team_id, v_day) THEN RAISE EXCEPTION 'call_up_play_down' USING ERRCODE = '22023'; END IF;
  UPDATE public.player_call_ups SET status = CASE WHEN p_agree THEN 'agreed' ELSE 'declined' END, answered_by_name = public.my_shown_name(), answered_at = now(), answer_note = NULLIF(btrim(p_note), '') WHERE id = p_id;
  IF p_agree THEN PERFORM public.seat_call_up(p_id); END IF;
END $$;
CREATE OR REPLACE FUNCTION public.call_up_choices(p_event uuid DEFAULT NULL, p_trip uuid DEFAULT NULL)
RETURNS TABLE(player_id uuid, player_name text, squad_number integer, goalkeeper boolean, team_id uuid, team_name text, name_display text, availability text, also_available boolean, yours boolean, approval_missing boolean, commitments jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH thing AS (
    SELECT e.team_id, e.date AS from_day, e.date AS to_day, e.event_type AS kind, public.runs_team(e.team_id) AS runs FROM public.events e WHERE e.id = p_event
    UNION ALL SELECT t.team_id, t.starts_on, t.ends_on, 'trip', public.runs_team_trips(t.team_id) FROM public.team_trips t WHERE t.id = p_trip AND p_event IS NULL)
  SELECT p.id, p.name, p.squad_number, p.type = 'goalkeeper', t.id, t.name, t.name_display_option::text, p.availability, public.available_to_squad(p.id, x.team_id), public.lets_player_go(p.id, x.team_id),
    x.kind NOT IN ('training', 'social', 'trip') AND public.play_down_missing(p.id, x.team_id, x.to_day),
    public.player_commitments(p.id, x.from_day - CASE WHEN x.kind = 'trip' THEN 0 ELSE 1 END, x.to_day + CASE WHEN x.kind = 'trip' THEN 0 ELSE 1 END, p_event)
  FROM thing x JOIN public.academy_squads s ON s.team_id <> x.team_id AND s.academy_id IN (SELECT here.academy_id FROM public.academy_squads here WHERE here.team_id = x.team_id UNION SELECT w.academy_id FROM public.academy_pathway_teams w WHERE w.team_id = x.team_id)
    JOIN public.teams t ON t.id = s.team_id JOIN public.players p ON p.team_id = t.id
  WHERE x.runs AND public.may_be_called_up(p.id, x.team_id) AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND NOT EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.status IN ('asked', 'agreed') AND (c.event_id = p_event OR c.trip_id = p_trip))
  ORDER BY public.age_of_group(t.age_group), t.name, p.name, p.id;
$$;
CREATE OR REPLACE FUNCTION public.academy_call_ups(p_academy uuid)
RETURNS TABLE(id uuid, player_id uuid, player_name text, name_display text, from_team text, to_team text, event_id uuid, trip_id uuid, title text, opponent text, kind text, day date, start_time text, status text,
  asked_by_name text, asked_at timestamptz, note text, answered_by_name text, answer_note text, may_answer boolean, may_end boolean, commitments jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.id, p.id, p.name, own.name_display_option::text, own.name, t.name, c.event_id, c.trip_id, COALESCE(e.title, tr.name), e.opponent, COALESCE(e.event_type, 'trip'), COALESCE(e.date, tr.starts_on), to_char(e.start_time, 'HH24:MI'), c.status,
    c.asked_by_name, c.asked_at, c.note, c.answered_by_name, c.answer_note, c.status = 'asked' AND r.lets, c.status IN ('asked', 'agreed'),
    CASE WHEN r.lets AND c.status = 'asked' THEN public.player_commitments(p.id, COALESCE(e.date - 1, tr.starts_on), COALESCE(e.date + 1, tr.ends_on), c.event_id) ELSE '[]'::jsonb END
  FROM public.player_call_ups c JOIN public.players p ON p.id = c.player_id JOIN public.teams own ON own.id = p.team_id JOIN public.teams t ON t.id = c.team_id
    JOIN public.academy_squads s ON s.team_id = own.id AND s.academy_id = p_academy LEFT JOIN public.events e ON e.id = c.event_id LEFT JOIN public.team_trips tr ON tr.id = c.trip_id
    CROSS JOIN LATERAL (SELECT public.runs_team(p.team_id) AS lends, public.runs_team(c.team_id) AS borrows, public.lets_player_go(p.id, c.team_id) AS lets) r
  WHERE c.status <> 'ended' AND COALESCE(e.date, tr.ends_on) >= current_date AND (r.lends OR r.borrows)
  ORDER BY COALESCE(e.date, tr.starts_on), e.start_time, p.name, c.id;
$$;
CREATE OR REPLACE FUNCTION public.academy_other_squads(p_academy uuid)
RETURNS TABLE(player_id uuid, team_id uuid, team_name text, until date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT o.player_id, o.team_id, t.name, o.until FROM public.player_other_squads o JOIN public.players p ON p.id = o.player_id JOIN public.academy_squads s ON s.team_id = p.team_id AND s.academy_id = p_academy
    JOIN public.teams t ON t.id = o.team_id
  WHERE public.may_be_called_up(o.player_id, o.team_id) AND (o.until IS NULL OR o.until >= current_date) AND (public.follows_academy_team(p.team_id) OR public.follows_academy_team(o.team_id)) ORDER BY t.name, o.player_id;
$$;

REVOKE ALL ON FUNCTION public.under_age(text), public.club_has_team(uuid, uuid), public.goes_up_from(uuid, uuid), public.may_be_called_up(uuid, uuid), public.lets_player_go(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_pathway_team(uuid, uuid, boolean, integer), public.academy_pathway_list(uuid), public.my_pathway_teams() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_pathway_team(uuid, uuid, boolean, integer), public.academy_pathway_list(uuid), public.my_pathway_teams() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.under_age(text), public.club_has_team(uuid, uuid), public.goes_up_from(uuid, uuid), public.may_be_called_up(uuid, uuid), public.lets_player_go(uuid, uuid) TO service_role;
