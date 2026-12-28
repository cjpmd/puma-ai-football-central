-- One player, one record, one main squad, and still able to turn out for another age group in the same academy.
--   players.team_id      the main squad: reviews, growth, school and everything else about the player belongs to it.
--   player_other_squads  squads the head of academy has made them available to as well.
--   player_call_ups      one match, session or trip with another squad: asked by that squad's coach, agreed by the main squad's.
--   team_past_players    who used to be in a squad, so that its old results still have names.
-- The tables are closed; the functions below decide who may ask and what they learn.
-- An id of their own on these: with the pair as the key, the data service takes the table for a way from teams to players, and
-- every page that reads teams with their players is refused for not saying which way it means.
CREATE TABLE public.player_other_squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  until date,
  added_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, team_id)
);
CREATE INDEX player_other_squads_team ON public.player_other_squads (team_id);
CREATE TABLE public.player_call_ups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  trip_id uuid REFERENCES public.team_trips(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'asked' CHECK (status IN ('asked', 'agreed', 'declined', 'ended')),
  asked_by uuid,
  asked_by_name text NOT NULL DEFAULT 'A coach',
  asked_at timestamptz NOT NULL DEFAULT now(),
  note text CHECK (length(note) <= 300),
  answered_by_name text,
  answered_at timestamptz,
  answer_note text CHECK (length(answer_note) <= 300),
  CONSTRAINT player_call_ups_one_thing CHECK (num_nonnulls(event_id, trip_id) = 1),
  UNIQUE (player_id, event_id),
  UNIQUE (player_id, trip_id)
);
CREATE INDEX player_call_ups_event ON public.player_call_ups (event_id);
CREATE INDEX player_call_ups_team ON public.player_call_ups (team_id);
CREATE INDEX player_call_ups_trip ON public.player_call_ups (trip_id);
CREATE TABLE public.team_past_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  left_on date NOT NULL DEFAULT current_date,
  UNIQUE (team_id, player_id)
);
CREATE INDEX team_past_players_player ON public.team_past_players (player_id);
ALTER TABLE public.player_other_squads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_call_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_past_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_other_squads, public.player_call_ups, public.team_past_players FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_other_squads, public.player_call_ups, public.team_past_players TO service_role;

-- "Under 13" on a day, as the association counts it: by the year a player is born in, from the month its year starts. A season turns on 1 July.
CREATE FUNCTION public.academy_age_on(p_birth date, p_day date, p_year_starts integer)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$
  SELECT (EXTRACT(year FROM p_day)::integer - CASE WHEN EXTRACT(month FROM p_day) < 7 THEN 1 ELSE 0 END)
    - (EXTRACT(year FROM p_birth)::integer + CASE WHEN p_year_starts > 1 AND EXTRACT(month FROM p_birth) >= p_year_starts THEN 1 ELSE 0 END) + 1;
$$;
CREATE FUNCTION public.same_academy(p_one uuid, p_other uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_squads a JOIN public.academy_squads b ON b.academy_id = a.academy_id WHERE a.team_id = p_one AND b.team_id = p_other);
$$;
CREATE FUNCTION public.available_to_squad(p_player uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.player_other_squads o JOIN public.players p ON p.id = o.player_id WHERE o.player_id = p_player AND o.team_id = p_team
    AND (o.until IS NULL OR o.until >= current_date) AND public.same_academy(p.team_id, p_team));
$$;
-- Playing in an age group younger than their own needs the association's approval, where its rules say so.
CREATE FUNCTION public.play_down_missing(p_player uuid, p_team uuid, p_day date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE((SELECT r.play_down_by IS NOT NULL
      AND COALESCE(public.academy_age_on(p.date_of_birth, p_day, r.year_starts), public.age_of_group(own.age_group)) > public.age_of_group(t.age_group)
      AND NOT EXISTS (SELECT 1 FROM public.academy_play_down d WHERE d.player_id = p.id AND d.status = 'approved' AND d.approved_on <= p_day AND (d.expires_on IS NULL OR d.expires_on >= p_day))
    FROM public.players p JOIN public.teams own ON own.id = p.team_id JOIN public.academy_squads s ON s.team_id = p_team JOIN public.teams t ON t.id = s.team_id
      JOIN public.academies a ON a.id = s.academy_id JOIN public.academy_rulebooks r ON r.framework = a.framework
    WHERE p.id = p_player), false);
$$;
CREATE FUNCTION public.my_shown_name()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE((SELECT NULLIF(btrim(p.name), '') FROM public.profiles p WHERE p.id = auth.uid()), 'A coach');
$$;

-- Only for something still to come: it also removes the minutes planned for them.
CREATE FUNCTION public.take_out_of_event(p_event uuid, p_player uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  DELETE FROM public.team_squads WHERE event_id = p_event AND player_id = p_player;
  UPDATE public.event_selections s SET
    player_positions = (SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM jsonb_array_elements(s.player_positions) x WHERE COALESCE(x->>'playerId', x->>'player_id', '') <> p_player::text),
    substitute_players = (SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM jsonb_array_elements(COALESCE(s.substitute_players, '[]'::jsonb)) x WHERE x #>> '{}' <> p_player::text),
    captain_id = NULLIF(s.captain_id, p_player), updated_at = now()
  WHERE s.event_id = p_event AND (s.player_positions::text LIKE '%' || p_player || '%' OR s.substitute_players::text LIKE '%' || p_player || '%' OR s.captain_id = p_player);
  DELETE FROM public.event_player_stats WHERE event_id = p_event AND player_id = p_player;
  DELETE FROM public.event_availability WHERE event_id = p_event AND player_id = p_player AND role = 'player';
  DELETE FROM public.event_invitations WHERE event_id = p_event AND player_id = p_player;
END $$;
CREATE FUNCTION public.seat_call_up(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.player_call_ups;
BEGIN
  SELECT * INTO c FROM public.player_call_ups WHERE id = p_id;
  -- event_people() asks everyone called up, however the rest of the squad was asked. This is the reply they start with.
  IF c.event_id IS NOT NULL THEN
    INSERT INTO public.event_availability (event_id, user_id, player_id, role, status, notification_sent_at)
    SELECT c.event_id, (SELECT up.user_id FROM public.user_players up WHERE up.player_id = c.player_id AND NOT EXISTS (SELECT 1 FROM public.event_availability a WHERE a.event_id = c.event_id AND a.user_id = up.user_id AND a.role = 'player') ORDER BY up.user_id LIMIT 1),
      c.player_id, 'player', 'pending', now() ON CONFLICT DO NOTHING;
    -- Sent within a quarter of an hour, by the same run as reminders. It names the squad, never the child.
    INSERT INTO public.scheduled_notifications (event_id, notification_type, scheduled_time, target_users, notification_data)
    SELECT e.id, 'event_created', now(), x.people, jsonb_build_object('event_type', e.event_type, 'title', 'Called up to ' || t.name, 'body',
      CASE WHEN e.event_type IN ('match', 'fixture', 'friendly') AND NULLIF(btrim(e.opponent), '') IS NOT NULL THEN 'v ' || btrim(e.opponent) ELSE e.title END || ', ' || to_char(e.date, 'FMDy FMDD FMMon') || COALESCE(' at ' || to_char(e.start_time, 'HH24:MI'), '') || '. Are you going?')
    FROM public.events e JOIN public.teams t ON t.id = e.team_id CROSS JOIN LATERAL (SELECT jsonb_agg(DISTINCT up.user_id) AS people FROM public.user_players up WHERE up.player_id = c.player_id) x
    WHERE e.id = c.event_id AND x.people IS NOT NULL;
  ELSE INSERT INTO public.team_trip_players (trip_id, player_id) VALUES (c.trip_id, c.player_id) ON CONFLICT DO NOTHING; END IF;
END $$;

CREATE FUNCTION public.set_other_squad(p_player uuid, p_team uuid, p_on boolean, p_until date DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_own uuid; v_academy uuid;
BEGIN
  SELECT p.team_id INTO v_own FROM public.players p WHERE p.id = p_player AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive');
  SELECT s.academy_id INTO v_academy FROM public.academy_squads s WHERE s.team_id = v_own;
  IF v_academy IS NULL OR NOT public.is_academy_head(v_academy) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT p_on THEN DELETE FROM public.player_other_squads WHERE player_id = p_player AND team_id = p_team; RETURN; END IF;
  IF p_team = v_own THEN RAISE EXCEPTION 'call_up_own_squad' USING ERRCODE = '22023'; END IF;
  IF NOT public.same_academy(v_own, p_team) THEN RAISE EXCEPTION 'call_up_other_academy' USING ERRCODE = '42501'; END IF;
  IF p_until < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.player_other_squads (player_id, team_id, until, added_by) VALUES (p_player, p_team, p_until, auth.uid())
  ON CONFLICT (player_id, team_id) DO UPDATE SET until = EXCLUDED.until, added_by = EXCLUDED.added_by;
END $$;

-- Asks for a player from another squad. Agreed at once when the head has made them available to this one, or whoever asks runs both.
CREATE FUNCTION public.call_up(p_player uuid, p_event uuid DEFAULT NULL, p_trip uuid DEFAULT NULL, p_note text DEFAULT NULL)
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
  IF NOT public.same_academy(v_own, v_team) THEN RAISE EXCEPTION 'call_up_other_academy' USING ERRCODE = '42501'; END IF;
  IF v_day < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  IF v_type NOT IN ('training', 'social', 'trip') AND public.play_down_missing(p_player, v_team, v_day) THEN RAISE EXCEPTION 'call_up_play_down' USING ERRCODE = '22023'; END IF;
  v_status := CASE WHEN public.available_to_squad(p_player, v_team) OR public.runs_team(v_own) THEN 'agreed' ELSE 'asked' END;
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
CREATE FUNCTION public.answer_call_up(p_id uuid, p_agree boolean, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.player_call_ups; v_day date; v_type text;
BEGIN
  SELECT * INTO c FROM public.player_call_ups x WHERE x.id = p_id FOR UPDATE;
  IF c.id IS NULL OR NOT EXISTS (SELECT 1 FROM public.players p WHERE p.id = c.player_id AND public.runs_team(p.team_id)) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF c.status <> 'asked' THEN RAISE EXCEPTION 'call_up_answered' USING ERRCODE = '22023'; END IF;
  SELECT COALESCE(e.date, t.ends_on), COALESCE(e.event_type, 'trip') INTO v_day, v_type FROM (SELECT 1) one LEFT JOIN public.events e ON e.id = c.event_id LEFT JOIN public.team_trips t ON t.id = c.trip_id;
  IF p_agree AND v_day < current_date THEN RAISE EXCEPTION 'call_up_past' USING ERRCODE = '22023'; END IF;
  IF p_agree AND v_type NOT IN ('training', 'social', 'trip') AND public.play_down_missing(c.player_id, c.team_id, v_day) THEN RAISE EXCEPTION 'call_up_play_down' USING ERRCODE = '22023'; END IF;
  UPDATE public.player_call_ups SET status = CASE WHEN p_agree THEN 'agreed' ELSE 'declined' END, answered_by_name = public.my_shown_name(), answered_at = now(), answer_note = NULLIF(btrim(p_note), '') WHERE id = p_id;
  IF p_agree THEN PERFORM public.seat_call_up(p_id); END IF;
END $$;
-- Either squad's coach can call it off, until the player has played.
CREATE FUNCTION public.end_call_up(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.player_call_ups;
BEGIN
  SELECT * INTO c FROM public.player_call_ups x WHERE x.id = p_id FOR UPDATE;
  IF c.id IS NULL OR NOT (public.runs_team(c.team_id) OR (c.trip_id IS NOT NULL AND public.runs_team_trips(c.team_id)) OR EXISTS (SELECT 1 FROM public.players p WHERE p.id = c.player_id AND public.runs_team(p.team_id))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF c.event_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.event_player_stats x JOIN public.events e ON e.id = x.event_id WHERE x.event_id = c.event_id AND x.player_id = c.player_id AND x.minutes_played > 0
    -- Picking a team writes the minutes it plans, so only a match that has started counts.
    AND e.date + COALESCE(e.start_time, time '00:00') < now() AT TIME ZONE 'Europe/London') THEN RAISE EXCEPTION 'call_up_played' USING ERRCODE = '22023'; END IF;
  IF c.status = 'asked' THEN DELETE FROM public.player_call_ups WHERE id = p_id; RETURN; END IF;
  UPDATE public.player_call_ups SET status = 'ended', answered_by_name = public.my_shown_name(), answered_at = now() WHERE id = p_id;
  IF c.event_id IS NOT NULL THEN
    PERFORM public.take_out_of_event(c.event_id, c.player_id);
    -- Nobody is told about something already called off.
    DELETE FROM public.scheduled_notifications n WHERE n.event_id = c.event_id AND n.status = 'pending' AND n.notification_type = 'event_created'
      AND n.target_users = (SELECT jsonb_agg(DISTINCT up.user_id) FROM public.user_players up WHERE up.player_id = c.player_id);
  ELSE DELETE FROM public.team_trip_players WHERE trip_id = c.trip_id AND player_id = c.player_id; END IF;
END $$;

-- What else a player has on around a day, wherever in the academy it is: their own squad's calendar and other call-ups.
CREATE FUNCTION public.player_commitments(p_player uuid, p_from date, p_to date, p_but uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('team', t.name, 'title', e.title, 'opponent', e.opponent, 'type', e.event_type, 'date', e.date,
      'startTime', to_char(e.start_time, 'HH24:MI'), 'endTime', to_char(e.end_time, 'HH24:MI')) ORDER BY e.date, e.start_time, e.id), '[]'::jsonb)
  FROM public.players p JOIN public.events e ON e.date BETWEEN p_from AND p_to AND e.id IS DISTINCT FROM p_but JOIN public.teams t ON t.id = e.team_id
  WHERE p.id = p_player AND (
    EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.event_id = e.id AND c.status = 'agreed')
    OR (e.team_id = p.team_id AND (NOT EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id) OR EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id))))
    AND NOT EXISTS (SELECT 1 FROM public.event_availability a WHERE a.event_id = e.id AND a.player_id = p.id AND a.status = 'unavailable');
$$;
-- Everyone in the academy's other squads who could be asked: a name, a number and what clashes, never a review, a birthday or a health note.
CREATE FUNCTION public.call_up_choices(p_event uuid DEFAULT NULL, p_trip uuid DEFAULT NULL)
RETURNS TABLE(player_id uuid, player_name text, squad_number integer, goalkeeper boolean, team_id uuid, team_name text, name_display text, availability text, also_available boolean, yours boolean, approval_missing boolean, commitments jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH thing AS (
    SELECT e.team_id, e.date AS from_day, e.date AS to_day, e.event_type AS kind, public.runs_team(e.team_id) AS runs FROM public.events e WHERE e.id = p_event
    UNION ALL SELECT t.team_id, t.starts_on, t.ends_on, 'trip', public.runs_team_trips(t.team_id) FROM public.team_trips t WHERE t.id = p_trip AND p_event IS NULL)
  SELECT p.id, p.name, p.squad_number, p.type = 'goalkeeper', t.id, t.name, t.name_display_option::text, p.availability, public.available_to_squad(p.id, x.team_id), public.runs_team(t.id),
    x.kind NOT IN ('training', 'social', 'trip') AND public.play_down_missing(p.id, x.team_id, x.to_day),
    public.player_commitments(p.id, x.from_day - CASE WHEN x.kind = 'trip' THEN 0 ELSE 1 END, x.to_day + CASE WHEN x.kind = 'trip' THEN 0 ELSE 1 END, p_event)
  FROM thing x JOIN public.academy_squads here ON here.team_id = x.team_id JOIN public.academy_squads s ON s.academy_id = here.academy_id AND s.team_id <> x.team_id
    JOIN public.teams t ON t.id = s.team_id JOIN public.players p ON p.team_id = t.id
  WHERE x.runs AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND NOT EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.status IN ('asked', 'agreed') AND (c.event_id = p_event OR c.trip_id = p_trip))
  ORDER BY public.age_of_group(t.age_group), t.name, p.name, p.id;
$$;
-- The call-ups for one event or trip. The staff who have a player for the day read what keeps them safe on it, and stop reading it the day after.
CREATE FUNCTION public.call_ups_for(p_event uuid DEFAULT NULL, p_trip uuid DEFAULT NULL)
RETURNS TABLE(id uuid, player_id uuid, player_name text, squad_number integer, goalkeeper boolean, team_name text, name_display text, status text, asked_by_name text, note text, answered_by_name text, answer_note text, medical text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.id, p.id, p.name, p.squad_number, p.type = 'goalkeeper', t.name, t.name_display_option::text, c.status, c.asked_by_name, c.note, c.answered_by_name, c.answer_note,
    CASE WHEN c.event_id IS NOT NULL AND c.status = 'agreed' AND NOT public.runs_team_as_administrator(c.team_id)
      AND (SELECT e.date FROM public.events e WHERE e.id = c.event_id) BETWEEN current_date - 1 AND current_date + 14
      THEN (SELECT NULLIF(concat_ws('. ', NULLIF(btrim(m.conditions), ''), NULLIF(btrim(m.treatment), '')), '') FROM public.player_medical m WHERE m.player_id = p.id) END
  FROM public.player_call_ups c JOIN public.players p ON p.id = c.player_id JOIN public.teams t ON t.id = p.team_id
  WHERE (c.event_id = p_event OR (p_event IS NULL AND c.trip_id = p_trip)) AND c.status <> 'ended' AND (public.runs_team(c.team_id) OR (c.trip_id IS NOT NULL AND public.runs_team_trips(c.team_id)))
  ORDER BY p.name, p.id;
$$;
-- Everything between an academy's squads: call-ups from today on, for whoever runs either squad.
CREATE FUNCTION public.academy_call_ups(p_academy uuid)
RETURNS TABLE(id uuid, player_id uuid, player_name text, name_display text, from_team text, to_team text, event_id uuid, trip_id uuid, title text, opponent text, kind text, day date, start_time text, status text,
  asked_by_name text, asked_at timestamptz, note text, answered_by_name text, answer_note text, may_answer boolean, may_end boolean, commitments jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.id, p.id, p.name, own.name_display_option::text, own.name, t.name, c.event_id, c.trip_id, COALESCE(e.title, tr.name), e.opponent, COALESCE(e.event_type, 'trip'), COALESCE(e.date, tr.starts_on), to_char(e.start_time, 'HH24:MI'), c.status,
    c.asked_by_name, c.asked_at, c.note, c.answered_by_name, c.answer_note, c.status = 'asked' AND r.lends, c.status IN ('asked', 'agreed'),
    CASE WHEN r.lends AND c.status = 'asked' THEN public.player_commitments(p.id, COALESCE(e.date - 1, tr.starts_on), COALESCE(e.date + 1, tr.ends_on), c.event_id) ELSE '[]'::jsonb END
  FROM public.player_call_ups c JOIN public.players p ON p.id = c.player_id JOIN public.teams own ON own.id = p.team_id JOIN public.teams t ON t.id = c.team_id
    JOIN public.academy_squads s ON s.team_id = c.team_id AND s.academy_id = p_academy LEFT JOIN public.events e ON e.id = c.event_id LEFT JOIN public.team_trips tr ON tr.id = c.trip_id
    CROSS JOIN LATERAL (SELECT public.runs_team(p.team_id) AS lends, public.runs_team(c.team_id) AS borrows) r
  WHERE c.status <> 'ended' AND COALESCE(e.date, tr.ends_on) >= current_date AND (r.lends OR r.borrows)
  ORDER BY COALESCE(e.date, tr.starts_on), e.start_time, p.name, c.id;
$$;
CREATE FUNCTION public.academy_other_squads(p_academy uuid)
RETURNS TABLE(player_id uuid, team_id uuid, team_name text, until date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT o.player_id, o.team_id, t.name, o.until FROM public.player_other_squads o JOIN public.players p ON p.id = o.player_id JOIN public.academy_squads s ON s.team_id = p.team_id AND s.academy_id = p_academy
    JOIN public.academy_squads there ON there.team_id = o.team_id AND there.academy_id = p_academy JOIN public.teams t ON t.id = o.team_id
  WHERE (o.until IS NULL OR o.until >= current_date) AND (public.follows_academy_team(p.team_id) OR public.follows_academy_team(o.team_id)) ORDER BY t.name, o.player_id;
$$;

-- The players of a team for picking from, and for putting names to an event that has been: its own squad, those called up, and anyone recorded there who has since moved.
CREATE FUNCTION public.squad_for(p_team uuid, p_event uuid DEFAULT NULL)
RETURNS TABLE(player_id uuid, pickable boolean, from_team text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH ok AS (SELECT 1 WHERE (public.is_team_member(p_team) OR public.runs_team(p_team)) AND (p_event IS NULL OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND e.team_id = p_team))),
  own AS (SELECT p.id FROM public.players p WHERE p.team_id = p_team),
  called AS (SELECT c.player_id AS id FROM public.player_call_ups c WHERE c.event_id = p_event AND c.status = 'agreed'),
  recorded AS (
    SELECT x.player_id AS id FROM public.event_player_stats x WHERE x.event_id = p_event
    UNION SELECT q.player_id FROM public.team_squads q WHERE q.event_id = p_event
    UNION SELECT (y->>'playerId')::uuid FROM public.event_selections s, jsonb_array_elements(s.player_positions) y WHERE s.event_id = p_event AND y->>'playerId' ~ '^[0-9a-f-]{36}$'
    UNION SELECT (y #>> '{}')::uuid FROM public.event_selections s, jsonb_array_elements(COALESCE(s.substitute_players, '[]'::jsonb)) y WHERE s.event_id = p_event AND y #>> '{}' ~ '^[0-9a-f-]{36}$')
  SELECT p.id, p.id IN (SELECT id FROM called) OR (p.team_id = p_team AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')), CASE WHEN p.team_id <> p_team THEN t.name END
  FROM ok, public.players p JOIN public.teams t ON t.id = p.team_id
  WHERE p.id IN (SELECT id FROM own UNION SELECT id FROM called UNION SELECT id FROM recorded) ORDER BY p.id;
$$;

-- What each of the signed-in person's children has with a squad that isn't their main one.
CREATE FUNCTION public.my_other_squads()
RETURNS TABLE(player_id uuid, team_id uuid, team_name text, event_id uuid, trip_id uuid, until date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.player_id, c.team_id, t.name, c.event_id, c.trip_id, NULL::date FROM public.user_players up JOIN public.player_call_ups c ON c.player_id = up.player_id AND c.status = 'agreed' JOIN public.teams t ON t.id = c.team_id WHERE up.user_id = auth.uid()
  UNION ALL
  SELECT o.player_id, o.team_id, t.name, NULL, NULL, o.until FROM public.user_players up JOIN public.player_other_squads o ON o.player_id = up.player_id JOIN public.teams t ON t.id = o.team_id
  WHERE up.user_id = auth.uid() AND (o.until IS NULL OR o.until >= current_date) ORDER BY 1, 3, 4, 5;
$$;
CREATE FUNCTION public.my_call_up_events()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.event_id FROM public.user_players up JOIN public.player_call_ups c ON c.player_id = up.player_id WHERE up.user_id = auth.uid() AND c.status = 'agreed' AND c.event_id IS NOT NULL;
$$;
CREATE FUNCTION public.my_call_up_teams()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.team_id FROM public.user_players up JOIN public.player_call_ups c ON c.player_id = up.player_id WHERE up.user_id = auth.uid() AND c.status = 'agreed';
$$;
CREATE FUNCTION public.my_guest_players()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT c.player_id FROM public.user_teams ut JOIN public.player_call_ups c ON c.team_id = ut.team_id AND c.status = 'agreed' WHERE ut.user_id = auth.uid()
  UNION
  SELECT x.player_id FROM public.user_teams ut JOIN public.team_past_players x ON x.team_id = ut.team_id
  WHERE ut.user_id = auth.uid() AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin');
$$;
CREATE POLICY "Squads see called-up players, staff see past ones" ON public.players FOR SELECT TO authenticated USING (id IN (SELECT public.my_guest_players()));
CREATE POLICY "Families see what their child is called up to" ON public.events FOR SELECT TO authenticated USING (id IN (SELECT public.my_call_up_events()));
CREATE POLICY "Families see the squad their child is called up to" ON public.teams FOR SELECT TO authenticated USING (id IN (SELECT public.my_call_up_teams()));

-- A player who changes squad within the academy keeps their name in the old squad's results, and stops being a guest where they now belong.
CREATE FUNCTION public.player_changed_squad()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_gone boolean := COALESCE(NEW.status, 'active') IN ('left', 'inactive'); c record;
BEGIN
  IF NEW.team_id IS DISTINCT FROM OLD.team_id THEN
    IF public.same_academy(OLD.team_id, NEW.team_id) THEN
      INSERT INTO public.team_past_players (team_id, player_id) VALUES (OLD.team_id, NEW.id) ON CONFLICT (team_id, player_id) DO UPDATE SET left_on = EXCLUDED.left_on;
      DELETE FROM public.team_past_players WHERE team_id = NEW.team_id AND player_id = NEW.id;
      DELETE FROM public.player_other_squads WHERE player_id = NEW.id AND team_id = NEW.team_id;
      DELETE FROM public.player_call_ups WHERE player_id = NEW.id AND (status = 'asked' OR team_id = NEW.team_id);
    ELSE v_gone := true; END IF;
  END IF;
  IF v_gone THEN
    DELETE FROM public.player_other_squads WHERE player_id = NEW.id;
    FOR c IN SELECT x.id, x.event_id, x.trip_id FROM public.player_call_ups x LEFT JOIN public.events e ON e.id = x.event_id LEFT JOIN public.team_trips t ON t.id = x.trip_id
      WHERE x.player_id = NEW.id AND x.status IN ('asked', 'agreed') AND COALESCE(e.date, t.ends_on) > current_date LOOP
      IF c.event_id IS NOT NULL THEN PERFORM public.take_out_of_event(c.event_id, NEW.id); ELSE DELETE FROM public.team_trip_players WHERE trip_id = c.trip_id AND player_id = NEW.id; END IF;
      DELETE FROM public.player_call_ups WHERE id = c.id;
    END LOOP;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER player_changed_squad AFTER UPDATE OF team_id, status ON public.players FOR EACH ROW
  WHEN (OLD.team_id IS DISTINCT FROM NEW.team_id OR OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.player_changed_squad();

-- What already existed learns that a player can come from another squad.
CREATE OR REPLACE FUNCTION public.event_people(p_events uuid[], p_user uuid DEFAULT NULL::uuid)
 RETURNS TABLE(event_id uuid, user_id uuid, player_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH e AS (
    SELECT x.id, x.team_id, EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = x.id) AS picked
    FROM public.events x WHERE x.id = ANY (p_events))
  SELECT e.id, up.user_id, p.id
  FROM public.user_players up JOIN public.players p ON p.id = up.player_id
    JOIN e ON CASE WHEN e.picked THEN EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id) ELSE e.team_id = p.team_id END
      OR EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.event_id = e.id AND c.player_id = p.id AND c.status = 'agreed')
  WHERE (p_user IS NULL OR up.user_id = p_user) AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
  UNION
  SELECT e.id, s.user_id, NULL
  FROM (
      SELECT ut.team_id, ut.user_id, NULL::uuid AS staff_id, ut.through_academy FROM public.user_teams ut
        WHERE ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff')
      UNION ALL
      SELECT ts.team_id, us.user_id, ts.id, false FROM public.team_staff ts JOIN public.user_staff us ON us.staff_id = ts.id
    ) s JOIN e ON e.team_id = s.team_id
  WHERE (p_user IS NULL OR s.user_id = p_user)
    AND ((NOT e.picked AND NOT s.through_academy) OR EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id
      AND (i.staff_id = s.staff_id OR (i.invitee_type = 'staff' AND i.user_id = s.user_id))));
$function$;
CREATE OR REPLACE FUNCTION public.sees_session(p_event uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT public.runs_session(p_event) OR EXISTS (SELECT 1 FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id WHERE e.id = p_event AND ut.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.players p ON p.team_id = e.team_id JOIN public.user_players up ON up.player_id = p.id WHERE e.id = p_event AND up.user_id = auth.uid())
    OR p_event IN (SELECT public.my_call_up_events());
$function$;
CREATE OR REPLACE FUNCTION public.team_trip_player_in_team()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.team_trips t JOIN public.players p ON p.team_id = t.team_id WHERE t.id = NEW.trip_id AND p.id = NEW.player_id)
     AND NOT EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.trip_id = NEW.trip_id AND c.player_id = NEW.player_id AND c.status = 'agreed') THEN
    RAISE EXCEPTION 'player_not_in_team' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
DROP FUNCTION public.trip_squad(uuid);
CREATE FUNCTION public.trip_squad(p_team uuid, p_trip uuid DEFAULT NULL)
RETURNS TABLE(player_id uuid, player_name text, squad_number integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT p.id, p.name, p.squad_number FROM public.players p
  WHERE COALESCE(p.status, 'active') NOT IN ('left', 'inactive') AND public.runs_team_trips(p_team)
    AND (p.team_id = p_team OR EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.team_id = p_team AND c.trip_id = p_trip AND c.status = 'agreed'))
  ORDER BY p.squad_number, p.name;
$$;
CREATE OR REPLACE FUNCTION public.heading_elsewhere(p_event uuid)
RETURNS TABLE(player_id uuid, day date) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH e AS (SELECT x.id, x.team_id, x.date FROM public.events x WHERE x.id = p_event AND public.runs_session(p_event)),
  here AS (
    SELECT p.id, p.team_id FROM e JOIN public.players p ON p.team_id = e.team_id WHERE COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    UNION SELECT p.id, p.team_id FROM e JOIN public.player_call_ups c ON c.event_id = e.id AND c.status = 'agreed' JOIN public.players p ON p.id = c.player_id)
  -- Another club's team, once a parent has agreed to share.
  SELECT DISTINCT h.id, o.date::date FROM e, here h CROSS JOIN LATERAL public.shared_records(h.id) r JOIN public.players q ON q.id = r.player_id AND q.team_id <> h.team_id AND COALESCE(q.status, 'active') NOT IN ('left', 'inactive')
    JOIN public.events o ON o.team_id = q.team_id JOIN public.session_care c ON c.event_id = o.id AND c.headers_each IS NOT NULL
  WHERE o.date::date BETWEEN e.date::date - 31 AND e.date::date + 31
  UNION
  -- Another squad of the same academy: sessions they were called up to, and for a guest here their own squad's.
  SELECT h.id, o.date::date FROM e, here h JOIN public.player_call_ups u ON u.player_id = h.id AND u.status = 'agreed' JOIN public.events o ON o.id = u.event_id JOIN public.session_care c ON c.event_id = o.id AND c.headers_each IS NOT NULL
  WHERE o.id <> e.id AND o.date::date BETWEEN e.date::date - 31 AND e.date::date + 31
  UNION
  SELECT h.id, o.date::date FROM e, here h JOIN public.events o ON o.team_id = h.team_id JOIN public.session_care c ON c.event_id = o.id AND c.headers_each IS NOT NULL
  WHERE h.team_id <> e.team_id AND o.date::date BETWEEN e.date::date - 31 AND e.date::date + 31;
$$;

REVOKE ALL ON FUNCTION public.take_out_of_event(uuid, uuid), public.seat_call_up(uuid), public.player_changed_squad(), public.player_commitments(uuid, date, date, uuid),
  public.play_down_missing(uuid, uuid, date), public.available_to_squad(uuid, uuid), public.same_academy(uuid, uuid), public.my_shown_name() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_other_squad(uuid, uuid, boolean, date), public.call_up(uuid, uuid, uuid, text), public.answer_call_up(uuid, boolean, text), public.end_call_up(uuid), public.call_up_choices(uuid, uuid),
  public.call_ups_for(uuid, uuid), public.academy_call_ups(uuid), public.academy_other_squads(uuid), public.squad_for(uuid, uuid), public.my_other_squads(), public.my_call_up_events(), public.my_call_up_teams(),
  public.my_guest_players(), public.trip_squad(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_other_squad(uuid, uuid, boolean, date), public.call_up(uuid, uuid, uuid, text), public.answer_call_up(uuid, boolean, text), public.end_call_up(uuid), public.call_up_choices(uuid, uuid),
  public.call_ups_for(uuid, uuid), public.academy_call_ups(uuid), public.academy_other_squads(uuid), public.squad_for(uuid, uuid), public.my_other_squads(), public.my_call_up_events(), public.my_call_up_teams(),
  public.my_guest_players(), public.trip_squad(uuid, uuid) TO authenticated, service_role;
