-- The end of the year: everyone moves up together, on a day the head of academy chooses, and it can be undone.
ALTER TABLE public.academy_rulebooks ADD COLUMN new_year_on text CHECK (new_year_on ~ '^[01][0-9]-[0-3][0-9]$');
COMMENT ON COLUMN public.academy_rulebooks.new_year_on IS 'Month and day the association''s age groups change over, such as 07-01. Empty where no rule was found: the squads'' own season start is suggested instead.';
-- Premier League Youth Development Rules 2026/27: age groups run from 1 July to 30 June.
UPDATE public.academy_rulebooks SET new_year_on = '07-01' WHERE framework = 'eppp';

CREATE TABLE public.academy_year_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  moves_on date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'set', 'done', 'undone')),
  set_by uuid,
  set_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
CREATE UNIQUE INDEX academy_year_moves_one_open ON public.academy_year_moves (academy_id) WHERE status IN ('draft', 'set');
CREATE TABLE public.academy_year_move_players (
  move_id uuid NOT NULL REFERENCES public.academy_year_moves(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  from_team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  to_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  -- choose: nothing could be suggested, and somebody has to say.
  what text NOT NULL CHECK (what IN ('move', 'stay', 'leave', 'choose')),
  changed boolean NOT NULL DEFAULT false,
  old_number integer,
  old_category uuid,
  PRIMARY KEY (move_id, player_id)
);
ALTER TABLE public.academy_year_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_year_move_players ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_year_moves, public.academy_year_move_players FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_year_moves, public.academy_year_move_players TO service_role;

-- Who stays and who leaves is for the people who lead the academy, as "Next season" is, and not for a system administrator.
CREATE FUNCTION public.leads_year_move(p_move uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_year_moves m WHERE m.id = p_move AND public.is_academy_member(m.academy_id, ARRAY['head_of_academy', 'academy_admin']));
$$;
CREATE FUNCTION public.year_move_day(p_academy uuid)
RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT min(d) FROM (
    SELECT make_date(y, split_part(x.md, '-', 1)::integer, split_part(x.md, '-', 2)::integer) AS d FROM (
      SELECT COALESCE(r.new_year_on, (SELECT to_char(t.season_start, 'MM-DD') FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id WHERE s.academy_id = a.id
        AND to_char(t.season_start, 'MM-DD') <> '02-29' GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1), '08-01') AS md
      FROM public.academies a JOIN public.academy_rulebooks r ON r.framework = a.framework WHERE a.id = p_academy) x,
      generate_series(EXTRACT(year FROM current_date)::integer, EXTRACT(year FROM current_date)::integer + 1) y) z WHERE d >= current_date;
$$;
-- A suggestion for everyone not decided by hand, from what "Next season" says and then the year they were born in.
CREATE FUNCTION public.fill_year_move(p_move uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE m public.academy_year_moves; v_season text; v_year integer;
BEGIN
  SELECT * INTO m FROM public.academy_year_moves WHERE id = p_move;
  v_year := EXTRACT(year FROM m.moves_on)::integer - CASE WHEN EXTRACT(month FROM m.moves_on) < 7 THEN 1 ELSE 0 END;
  v_season := v_year || '/' || lpad(((v_year + 1) % 100)::text, 2, '0');
  DELETE FROM public.academy_year_move_players y USING public.players p WHERE y.move_id = p_move AND p.id = y.player_id
    AND (p.team_id <> y.from_team_id OR COALESCE(p.status, 'active') IN ('left', 'inactive') OR NOT y.changed OR (y.what = 'move' AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = y.to_team_id AND s.academy_id = m.academy_id)));
  INSERT INTO public.academy_year_move_players (move_id, player_id, from_team_id, to_team_id, what)
  SELECT p_move, p.id, p.team_id, CASE WHEN d.what = 'move' THEN nxt.id END, d.what
  FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id JOIN public.players p ON p.team_id = t.id JOIN public.academies a ON a.id = s.academy_id JOIN public.academy_rulebooks r ON r.framework = a.framework
    LEFT JOIN public.academy_pathway w ON w.player_id = p.id AND w.season = v_season
    CROSS JOIN LATERAL (SELECT public.academy_age_on(p.date_of_birth, m.moves_on, r.year_starts) AS age) g
    LEFT JOIN LATERAL (SELECT o.id FROM public.academy_squads x JOIN public.teams o ON o.id = x.team_id WHERE x.academy_id = m.academy_id AND public.age_of_group(o.age_group) = g.age
      ORDER BY (regexp_replace(o.name, '\d+', '') = regexp_replace(t.name, '\d+', '')) DESC, o.name, o.id LIMIT 1) nxt ON true
    CROSS JOIN LATERAL (SELECT CASE WHEN w.plan = 'leave' THEN 'leave' WHEN w.plan = 'stay' OR g.age = public.age_of_group(t.age_group) THEN 'stay' WHEN nxt.id IS NOT NULL THEN 'move' ELSE 'choose' END AS what) d
  WHERE s.academy_id = m.academy_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
  ON CONFLICT (move_id, player_id) DO NOTHING;
END $$;
CREATE FUNCTION public.start_year_move(p_academy uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin']) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.academy_year_moves (academy_id, moves_on) VALUES (p_academy, public.year_move_day(p_academy)) ON CONFLICT DO NOTHING;
  SELECT m.id INTO v_id FROM public.academy_year_moves m WHERE m.academy_id = p_academy AND m.status IN ('draft', 'set');
  PERFORM public.fill_year_move(v_id);
  RETURN v_id;
END $$;
CREATE FUNCTION public.change_year_move(p_move uuid, p_day date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.leads_year_move(p_move) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_day IS NULL OR p_day < current_date OR p_day > current_date + 400 THEN RAISE EXCEPTION 'year_move_day' USING ERRCODE = '22023'; END IF;
  -- A new day can mean a new season, so it is looked at again before it is confirmed.
  UPDATE public.academy_year_moves SET moves_on = p_day, status = 'draft' WHERE id = p_move AND status IN ('draft', 'set');
  IF NOT FOUND THEN RAISE EXCEPTION 'year_move_closed' USING ERRCODE = '22023'; END IF;
  PERFORM public.fill_year_move(p_move);
END $$;
CREATE FUNCTION public.decide_year_move(p_move uuid, p_players uuid[], p_what text, p_team uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v_academy uuid;
BEGIN
  IF NOT public.leads_year_move(p_move) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  SELECT m.academy_id INTO v_academy FROM public.academy_year_moves m WHERE m.id = p_move AND m.status IN ('draft', 'set') FOR UPDATE;
  IF v_academy IS NULL THEN RAISE EXCEPTION 'year_move_closed' USING ERRCODE = '22023'; END IF;
  IF p_what NOT IN ('move', 'stay', 'leave') OR (p_what = 'move' AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND s.academy_id = v_academy)) THEN RAISE EXCEPTION 'year_move_squad' USING ERRCODE = '22023'; END IF;
  UPDATE public.academy_year_move_players y SET what = CASE WHEN p_what = 'move' AND y.from_team_id = p_team THEN 'stay' ELSE p_what END, to_team_id = CASE WHEN p_what = 'move' AND y.from_team_id <> p_team THEN p_team END, changed = true
  WHERE y.move_id = p_move AND y.player_id = ANY (p_players);
END $$;

-- Moves players between squads of one academy at once, with their families, their numbers where those are free, and the calendar.
CREATE FUNCTION public.move_players_between_squads(p_academy uuid, p_by uuid, p_moves jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r record; v_whole uuid[]; v_number integer; v_seen uuid[];
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS year_movers (player_id uuid PRIMARY KEY, from_team uuid, to_team uuid, number integer, category uuid) ON COMMIT DROP;
  TRUNCATE pg_temp.year_movers;
  INSERT INTO pg_temp.year_movers SELECT p.id, p.team_id, (x->>'to')::uuid, COALESCE((x->>'number')::integer, p.squad_number), (x->>'category')::uuid
    FROM jsonb_array_elements(p_moves) x JOIN public.players p ON p.id = (x->>'player')::uuid WHERE p.team_id <> (x->>'to')::uuid;
  -- Coming events that asked a squad's every player by name ask every player of the new squad.
  SELECT array_agg(e.id) INTO v_whole FROM public.events e WHERE e.team_id IN (SELECT to_team FROM pg_temp.year_movers) AND e.date >= current_date
    AND EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = e.team_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive') AND NOT EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id));
  -- The old squad's coming events let go of them.
  FOR r IN SELECT DISTINCT e.id AS event_id, m.player_id FROM pg_temp.year_movers m JOIN public.events e ON e.team_id = m.from_team AND e.date > current_date
    WHERE EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = m.player_id) OR EXISTS (SELECT 1 FROM public.event_availability a WHERE a.event_id = e.id AND a.player_id = m.player_id)
      OR EXISTS (SELECT 1 FROM public.team_squads q WHERE q.event_id = e.id AND q.player_id = m.player_id) OR EXISTS (SELECT 1 FROM public.event_selections s WHERE s.event_id = e.id AND (s.player_positions::text || s.substitute_players::text) LIKE '%' || m.player_id || '%')
  LOOP PERFORM public.take_out_of_event(r.event_id, r.player_id); END LOOP;
  -- Out of the way first, because two squads swap numbers.
  UPDATE public.players p SET squad_number = -1000000 - x.n FROM (SELECT m.player_id, row_number() OVER (ORDER BY m.player_id) AS n FROM pg_temp.year_movers m) x WHERE p.id = x.player_id;
  FOR r IN SELECT * FROM pg_temp.year_movers m ORDER BY m.to_team, m.number, m.player_id LOOP
    SELECT CASE WHEN r.number > 0 AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = r.to_team AND p.squad_number = r.number) THEN r.number
      ELSE (SELECT min(n) FROM generate_series(1, 999) n WHERE NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = r.to_team AND p.squad_number = n) AND NOT EXISTS (SELECT 1 FROM pg_temp.year_movers o WHERE o.to_team = r.to_team AND o.number = n)) END INTO v_number;
    UPDATE public.players SET team_id = r.to_team, squad_number = v_number, performance_category_id = r.category, updated_at = now() WHERE id = r.player_id;
    INSERT INTO public.player_transfers (player_id, from_team_id, to_team_id, transfer_date, status, requested_by, accepted_by, data_transfer_options)
    VALUES (r.player_id, r.from_team, r.to_team, current_date, 'accepted', p_by, p_by, '{"full": true, "events": true, "comments": true, "attributes": true, "objectives": true}');
  END LOOP;
  -- Families follow, and leave the old squad unless they have another child there.
  INSERT INTO public.user_teams (user_id, team_id, role) SELECT DISTINCT up.user_id, m.to_team, CASE WHEN up.relationship = 'self' THEN 'team_player' ELSE 'team_parent' END
  FROM pg_temp.year_movers m JOIN public.user_players up ON up.player_id = m.player_id ON CONFLICT (user_id, team_id, role) DO NOTHING;
  DELETE FROM public.user_teams ut USING pg_temp.year_movers m, public.user_players up WHERE up.player_id = m.player_id AND ut.user_id = up.user_id AND ut.team_id = m.from_team AND ut.role IN ('team_parent', 'team_player', 'parent', 'player')
    AND NOT EXISTS (SELECT 1 FROM public.user_players o JOIN public.players p ON p.id = o.player_id WHERE o.user_id = up.user_id AND p.team_id = m.from_team);
  INSERT INTO public.event_invitations (event_id, user_id, invitee_type, player_id) SELECT e.id, up.user_id, 'player', m.player_id FROM public.events e JOIN pg_temp.year_movers m ON m.to_team = e.team_id LEFT JOIN public.user_players up ON up.player_id = m.player_id
  WHERE e.id = ANY (v_whole) ON CONFLICT DO NOTHING;
END $$;
CREATE FUNCTION public.run_year_move(p_move uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE m public.academy_year_moves; r record;
BEGIN
  SELECT * INTO m FROM public.academy_year_moves WHERE id = p_move AND status = 'set' FOR UPDATE;
  IF m.id IS NULL THEN RETURN; END IF;
  -- Nobody who moved, joined or left since it was confirmed is touched.
  DELETE FROM public.academy_year_move_players y USING public.players p WHERE y.move_id = p_move AND p.id = y.player_id AND (p.team_id <> y.from_team_id OR COALESCE(p.status, 'active') IN ('left', 'inactive') OR y.what = 'choose'
    OR (y.what = 'move' AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = y.to_team_id AND s.academy_id = m.academy_id)));
  UPDATE public.academy_year_move_players y SET old_number = p.squad_number, old_category = p.performance_category_id FROM public.players p WHERE y.move_id = p_move AND p.id = y.player_id;
  FOR r IN SELECT y.player_id, y.from_team_id FROM public.academy_year_move_players y WHERE y.move_id = p_move AND y.what = 'leave' LOOP
    PERFORM public.take_out_of_event(e.id, r.player_id) FROM public.events e WHERE e.team_id = r.from_team_id AND e.date > current_date;
    UPDATE public.players SET status = 'left', leave_date = current_date, updated_at = now() WHERE id = r.player_id;
  END LOOP;
  PERFORM public.move_players_between_squads(m.academy_id, m.set_by, (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', y.player_id, 'to', y.to_team_id)), '[]'::jsonb) FROM public.academy_year_move_players y WHERE y.move_id = p_move AND y.what = 'move'));
  UPDATE public.academy_year_moves SET status = 'done', done_at = now() WHERE id = p_move;
END $$;
CREATE FUNCTION public.confirm_year_move(p_move uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE m public.academy_year_moves;
BEGIN
  IF NOT public.leads_year_move(p_move) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  SELECT * INTO m FROM public.academy_year_moves WHERE id = p_move FOR UPDATE;
  IF m.status NOT IN ('draft', 'set') THEN RAISE EXCEPTION 'year_move_closed' USING ERRCODE = '22023'; END IF;
  IF m.moves_on < current_date THEN RAISE EXCEPTION 'year_move_day' USING ERRCODE = '22023'; END IF;
  IF EXISTS (SELECT 1 FROM public.academy_year_move_players y WHERE y.move_id = p_move AND y.what = 'choose')
     OR EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.players p ON p.team_id = s.team_id WHERE s.academy_id = m.academy_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
       AND NOT EXISTS (SELECT 1 FROM public.academy_year_move_players y WHERE y.move_id = p_move AND y.player_id = p.id AND y.from_team_id = p.team_id)) THEN RAISE EXCEPTION 'year_move_undecided' USING ERRCODE = '22023'; END IF;
  UPDATE public.academy_year_moves SET status = 'set', set_by = auth.uid(), set_by_name = public.my_shown_name() WHERE id = p_move;
  IF m.moves_on <= current_date THEN PERFORM public.run_year_move(p_move); RETURN 'done'; END IF;
  RETURN 'set';
END $$;
CREATE FUNCTION public.cancel_year_move(p_move uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT public.leads_year_move(p_move) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.academy_year_moves WHERE id = p_move AND status IN ('draft', 'set');
  IF NOT FOUND THEN RAISE EXCEPTION 'year_move_closed' USING ERRCODE = '22023'; END IF;
END $$;
-- For a month. Anyone moved again since, by hand, stays where they were put.
CREATE FUNCTION public.undo_year_move(p_move uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE m public.academy_year_moves;
BEGIN
  IF NOT public.leads_year_move(p_move) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  SELECT * INTO m FROM public.academy_year_moves WHERE id = p_move FOR UPDATE;
  IF m.status <> 'done' OR m.done_at < now() - interval '28 days' THEN RAISE EXCEPTION 'year_move_closed' USING ERRCODE = '22023'; END IF;
  UPDATE public.players p SET status = 'active', leave_date = NULL, updated_at = now() FROM public.academy_year_move_players y
    WHERE y.move_id = p_move AND y.what = 'leave' AND p.id = y.player_id AND p.team_id = y.from_team_id AND p.status = 'left' AND p.leave_date = m.done_at::date;
  PERFORM public.move_players_between_squads(m.academy_id, auth.uid(), (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', y.player_id, 'to', y.from_team_id, 'number', y.old_number, 'category', y.old_category)), '[]'::jsonb)
    FROM public.academy_year_move_players y JOIN public.players p ON p.id = y.player_id AND p.team_id = y.to_team_id WHERE y.move_id = p_move AND y.what = 'move'));
  UPDATE public.academy_year_moves SET status = 'undone' WHERE id = p_move;
END $$;
CREATE FUNCTION public.read_year_move(p_academy uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT CASE WHEN public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin']) THEN jsonb_build_object(
    'suggested', public.year_move_day(p_academy),
    'fromRules', (SELECT r.new_year_on IS NOT NULL FROM public.academies a JOIN public.academy_rulebooks r ON r.framework = a.framework WHERE a.id = p_academy),
    'open', (SELECT jsonb_build_object('id', m.id, 'day', m.moves_on, 'status', m.status, 'by', m.set_by_name, 'players', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'nameDisplay', t.name_display_option, 'number', p.squad_number, 'from', y.from_team_id, 'to', y.to_team_id, 'what', y.what, 'changed', y.changed,
          'age', public.academy_age_on(p.date_of_birth, m.moves_on, r.year_starts)) ORDER BY public.age_of_group(t.age_group), t.name, p.name, p.id), '[]'::jsonb)
        FROM public.academy_year_move_players y JOIN public.players p ON p.id = y.player_id JOIN public.teams t ON t.id = y.from_team_id JOIN public.academies a ON a.id = m.academy_id JOIN public.academy_rulebooks r ON r.framework = a.framework WHERE y.move_id = m.id))
      FROM public.academy_year_moves m WHERE m.academy_id = p_academy AND m.status IN ('draft', 'set')),
    'last', (SELECT jsonb_build_object('id', m.id, 'day', m.done_at::date, 'by', m.set_by_name, 'moved', (SELECT count(*) FROM public.academy_year_move_players y WHERE y.move_id = m.id AND y.what = 'move'),
        'left', (SELECT count(*) FROM public.academy_year_move_players y WHERE y.move_id = m.id AND y.what = 'leave'), 'undoUntil', (m.done_at + interval '28 days')::date)
      FROM public.academy_year_moves m WHERE m.academy_id = p_academy AND m.status = 'done' AND m.done_at > now() - interval '28 days' ORDER BY m.done_at DESC LIMIT 1)) END;
$$;
CREATE FUNCTION public.run_due_year_moves()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r record;
BEGIN
  -- One academy's trouble doesn't hold up another's.
  FOR r IN SELECT m.id FROM public.academy_year_moves m WHERE m.status = 'set' AND m.moves_on <= (now() AT TIME ZONE 'Europe/London')::date LOOP
    BEGIN PERFORM public.run_year_move(r.id); EXCEPTION WHEN OTHERS THEN RAISE WARNING 'year move % not made: %', r.id, SQLERRM; END;
  END LOOP;
END $$;
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('run-due-year-moves', '12 0,1,6 * * *', 'SELECT public.run_due_year_moves()'); END IF;
END $do$;
REVOKE ALL ON FUNCTION public.year_move_day(uuid), public.fill_year_move(uuid), public.move_players_between_squads(uuid, uuid, jsonb), public.run_year_move(uuid), public.run_due_year_moves(), public.leads_year_move(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.start_year_move(uuid), public.change_year_move(uuid, date), public.decide_year_move(uuid, uuid[], text, uuid), public.confirm_year_move(uuid), public.cancel_year_move(uuid), public.undo_year_move(uuid), public.read_year_move(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_year_move(uuid), public.change_year_move(uuid, date), public.decide_year_move(uuid, uuid[], text, uuid), public.confirm_year_move(uuid), public.cancel_year_move(uuid), public.undo_year_move(uuid), public.read_year_move(uuid) TO authenticated, service_role;
