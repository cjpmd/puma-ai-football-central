-- Running the week: who came to a session, what each week is for, bringing in a squad from a spreadsheet, notices, and the academy's report.
--
-- What is decided here, not on the screens:
--   * who came is written by the people who run the team, and says nothing about health: an absence has a reason, never a diagnosis;
--   * a register writes the "time on the ball" minutes itself, so the same hour is never counted twice;
--   * a notice goes to whole squads or to staff, never to one child, and a coach can write only to the squads they coach;
--   * a family sees its own notices and nobody else's answer; only senders see who hasn't read one;
--   * the report is for whoever leads the academy. Injuries are a count and days missed for the whole academy, and only once five players have had one.

-- ---------------------------------------------------------------------------
-- 1. Who came
-- ---------------------------------------------------------------------------
CREATE TABLE public.session_registers (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  minutes smallint NOT NULL CHECK (minutes BETWEEN 1 AND 300),
  taken_by_name text NOT NULL DEFAULT public.my_name(),
  taken_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.session_register_players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.session_registers(event_id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  came boolean NOT NULL,
  why text CHECK (why IN ('told_us', 'school', 'other_team', 'not_available', 'no_word')),
  UNIQUE (event_id, player_id),
  CONSTRAINT session_register_why CHECK (why IS NULL OR NOT came)
);
COMMENT ON COLUMN public.session_register_players.why IS 'In general words. Never an illness or an injury: those are the physio''s.';
CREATE INDEX session_register_players_player_idx ON public.session_register_players (player_id);
CREATE TABLE public.session_register_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.session_registers(event_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  UNIQUE (event_id, user_id)
);
CREATE INDEX session_register_staff_user_idx ON public.session_register_staff (user_id);

CREATE FUNCTION public.takes_register(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND e.event_type = 'training' AND (public.runs_team(e.team_id) OR public.coaches_academy_team(e.team_id)));
$$;
-- Whoever the session is for: the squad, or those picked, and anyone called up. And anyone already on its register, who may have left since.
CREATE FUNCTION public.register_players(p_event uuid)
RETURNS TABLE (player_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id FROM public.events e JOIN public.players p ON p.team_id = e.team_id
  WHERE e.id = p_event AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND (NOT EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id) OR EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id))
  UNION SELECT c.player_id FROM public.player_call_ups c WHERE c.event_id = p_event AND c.status = 'agreed'
  UNION SELECT r.player_id FROM public.session_register_players r WHERE r.event_id = p_event;
$$;
CREATE FUNCTION public.register_staff(p_event uuid)
RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ut.user_id FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id
  WHERE e.id = p_event AND NOT ut.through_academy AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff')
  UNION SELECT ua.user_id FROM public.events e JOIN public.academy_squads s ON s.team_id = e.team_id JOIN public.user_academies ua ON ua.academy_id = s.academy_id
  WHERE e.id = p_event AND ua.role IN ('head_of_academy', 'academy_coach', 'physio', 'academy_staff') AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
    AND (ua.team_ids IS NULL OR cardinality(ua.team_ids) = 0 OR e.team_id = ANY (ua.team_ids))
  UNION SELECT r.user_id FROM public.session_register_staff r WHERE r.event_id = p_event;
$$;

CREATE FUNCTION public.session_register(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.takes_register(p_event) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT jsonb_build_object('event', e.id, 'team', t.name, 'title', e.title, 'day', e.date, 'startTime', to_char(e.start_time, 'HH24:MI'),
      'minutes', COALESCE(r.minutes, CASE WHEN e.end_time > e.start_time THEN LEAST(300, GREATEST(1, (EXTRACT(epoch FROM e.end_time - e.start_time) / 60)::integer)) ELSE 90 END),
      'takenBy', r.taken_by_name, 'takenAt', r.taken_at,
      'players', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'number', p.squad_number, 'squad', p.team_id, 'came', x.came, 'why', x.why,
          'reply', (SELECT CASE a.status WHEN 'available' THEN 'going' WHEN 'unavailable' THEN 'not_going' END FROM public.event_availability a WHERE a.event_id = e.id AND a.player_id = p.id AND a.role = 'player'
            ORDER BY a.status IN ('available', 'unavailable') DESC LIMIT 1)) ORDER BY p.name, p.id), '[]'::jsonb)
        FROM public.register_players(e.id) f JOIN public.players p ON p.id = f.player_id LEFT JOIN public.session_register_players x ON x.event_id = e.id AND x.player_id = p.id),
      'staff', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', u.id, 'name', COALESCE(NULLIF(btrim(u.name), ''), 'Staff'), 'came', EXISTS (SELECT 1 FROM public.session_register_staff x WHERE x.event_id = e.id AND x.user_id = u.id)) ORDER BY u.name, u.id), '[]'::jsonb)
        FROM public.register_staff(e.id) f JOIN public.profiles u ON u.id = f.user_id))
    FROM public.events e JOIN public.teams t ON t.id = e.team_id LEFT JOIN public.session_registers r ON r.event_id = e.id WHERE e.id = p_event);
END;
$$;

-- A player's minutes with the club on one day, from every register that day. Two sessions add up, and a day logged by hand gives way to the register.
CREATE FUNCTION public.count_register_minutes(p_player uuid, p_day date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_minutes integer;
BEGIN
  IF NOT public.academy_has(p_player, 'practice') THEN
    RETURN;
  END IF;
  SELECT SUM(r.minutes) INTO v_minutes FROM public.session_register_players x JOIN public.session_registers r ON r.event_id = x.event_id JOIN public.events e ON e.id = x.event_id
  WHERE x.player_id = p_player AND x.came AND e.date::date = p_day;
  DELETE FROM public.academy_practice a WHERE a.player_id = p_player AND a.day = p_day AND a.kind = 'club';
  IF v_minutes > 0 THEN
    INSERT INTO public.academy_practice (player_id, day, kind, minutes, added_by_name) VALUES (p_player, p_day, 'club', LEAST(v_minutes, 300), public.my_name());
  END IF;
END;
$$;

CREATE FUNCTION public.save_session_register(p_event uuid, p_minutes integer, p_came uuid[], p_why jsonb, p_staff uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_day date;
  v_player uuid;
BEGIN
  IF NOT public.takes_register(p_event) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT e.date::date INTO v_day FROM public.events e WHERE e.id = p_event FOR UPDATE;
  -- A day ahead of the server's is still today for somebody.
  IF v_day > current_date + 1 THEN
    RAISE EXCEPTION 'register_ahead' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_came) x WHERE x NOT IN (SELECT f.player_id FROM public.register_players(p_event) f))
    OR EXISTS (SELECT 1 FROM unnest(p_staff) x WHERE x NOT IN (SELECT f.user_id FROM public.register_staff(p_event) f)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.session_registers (event_id, minutes) VALUES (p_event, p_minutes)
  ON CONFLICT (event_id) DO UPDATE SET minutes = EXCLUDED.minutes, taken_by_name = public.my_name(), taken_at = now();
  INSERT INTO public.session_register_players (event_id, player_id, came, why)
  SELECT p_event, f.player_id, f.player_id = ANY (COALESCE(p_came, '{}')), CASE WHEN f.player_id = ANY (COALESCE(p_came, '{}')) THEN NULL ELSE NULLIF(p_why->>(f.player_id::text), '') END
  FROM public.register_players(p_event) f
  ON CONFLICT (event_id, player_id) DO UPDATE SET came = EXCLUDED.came, why = EXCLUDED.why;
  DELETE FROM public.session_register_staff x WHERE x.event_id = p_event AND x.user_id <> ALL (COALESCE(p_staff, '{}'));
  INSERT INTO public.session_register_staff (event_id, user_id) SELECT DISTINCT p_event, x FROM unnest(p_staff) x ON CONFLICT (event_id, user_id) DO NOTHING;
  FOR v_player IN SELECT x.player_id FROM public.session_register_players x WHERE x.event_id = p_event LOOP
    PERFORM public.count_register_minutes(v_player, v_day);
  END LOOP;
END;
$$;

-- Which sessions have a register, and how many came, for the squads the caller coaches.
CREATE FUNCTION public.academy_registers(p_academy uuid, p_from date, p_to date)
RETURNS TABLE (event_id uuid, minutes integer, came integer, listed integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (SELECT s.team_id FROM public.academy_squads s WHERE s.academy_id = p_academy AND public.coaches_academy_team(s.team_id))
  SELECT r.event_id, r.minutes::integer, count(*) FILTER (WHERE x.came)::integer, count(x.id)::integer
  FROM mine m JOIN public.events e ON e.team_id = m.team_id JOIN public.session_registers r ON r.event_id = e.id LEFT JOIN public.session_register_players x ON x.event_id = e.id
  WHERE e.date::date BETWEEN p_from AND p_to GROUP BY r.event_id, r.minutes ORDER BY r.event_id;
$$;
-- Who really came, so a season's attendance stops counting a "Going" from somebody who didn't. Staff read the squad; a family reads its own.
CREATE FUNCTION public.session_attendance(p_events uuid[])
RETURNS TABLE (event_id uuid, player_id uuid, came boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH e AS (SELECT x.id, public.runs_team(x.team_id) OR public.coaches_academy_team(x.team_id) AS staff FROM public.events x JOIN public.session_registers r ON r.event_id = x.id WHERE x.id = ANY (p_events))
  SELECT r.event_id, r.player_id, r.came FROM e JOIN public.session_register_players r ON r.event_id = e.id
  WHERE e.staff OR public.is_linked_to_player(auth.uid(), r.player_id) ORDER BY r.event_id, r.player_id;
$$;

-- ---------------------------------------------------------------------------
-- 2. What each week is for
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_week_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  week_on date NOT NULL CHECK (EXTRACT(isodow FROM week_on) = 1),
  focus text CHECK (length(focus) <= 200),
  topics uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(topics) <= 12),
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, week_on)
);
CREATE FUNCTION public.save_week_plan(p_team uuid, p_week date, p_focus text, p_topics uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy uuid;
  v_topics uuid[] := COALESCE((SELECT array_agg(DISTINCT x) FROM unnest(p_topics) x), '{}');
BEGIN
  SELECT s.academy_id INTO v_academy FROM public.academy_squads s WHERE s.team_id = p_team AND public.coaches_academy_team(p_team);
  IF v_academy IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  -- As with a session: one taken off the list since can stay where it was, but not be added.
  IF EXISTS (SELECT 1 FROM unnest(v_topics) x WHERE NOT EXISTS (SELECT 1 FROM public.academy_curriculum c WHERE c.id = x AND c.academy_id = v_academy
    AND (c.archived_at IS NULL OR EXISTS (SELECT 1 FROM public.academy_week_plans w WHERE w.team_id = p_team AND w.week_on = p_week AND x = ANY (w.topics))))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(btrim(p_focus), '') IS NULL AND cardinality(v_topics) = 0 THEN
    DELETE FROM public.academy_week_plans w WHERE w.team_id = p_team AND w.week_on = p_week;
    RETURN;
  END IF;
  INSERT INTO public.academy_week_plans (team_id, week_on, focus, topics) VALUES (p_team, p_week, NULLIF(btrim(p_focus), ''), v_topics)
  ON CONFLICT (team_id, week_on) DO UPDATE SET focus = EXCLUDED.focus, topics = EXCLUDED.topics, updated_by_name = public.my_name(), updated_at = now();
END;
$$;
CREATE FUNCTION public.academy_weeks(p_academy uuid, p_from date, p_to date)
RETURNS TABLE (team_id uuid, week_on date, focus text, topics uuid[], updated_by_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.team_id, w.week_on, w.focus, w.topics, w.updated_by_name FROM public.academy_squads s JOIN public.academy_week_plans w ON w.team_id = s.team_id
  WHERE s.academy_id = p_academy AND public.coaches_academy_team(s.team_id) AND w.week_on BETWEEN p_from AND p_to ORDER BY w.week_on, w.team_id;
$$;

-- ---------------------------------------------------------------------------
-- 3. Bringing in a squad
-- ---------------------------------------------------------------------------
-- Everyone in the list who isn't in the squad already, by name and birthday. A number that is missing or taken becomes the next free one.
CREATE FUNCTION public.add_squad_players(p_team uuid, p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row jsonb;
  v_name text;
  v_born date;
  v_number integer;
  v_added integer := 0;
  v_known integer := 0;
BEGIN
  IF NOT public.runs_team(p_team) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'squad_list_length' USING ERRCODE = '22023';
  END IF;
  -- Two people pasting the same list at once.
  PERFORM 1 FROM public.teams t WHERE t.id = p_team FOR UPDATE;
  FOR v_row IN SELECT x FROM jsonb_array_elements(p_rows) x LOOP
    v_name := regexp_replace(btrim(v_row->>'name'), '\s+', ' ', 'g');
    v_born := (v_row->>'born')::date;
    IF v_name IS NULL OR length(v_name) NOT BETWEEN 1 AND 120 OR v_born IS NULL OR v_born > current_date - 1095 OR v_born < current_date - 36525 THEN
      RAISE EXCEPTION 'squad_list_details' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = p_team AND lower(btrim(p.name)) = lower(v_name) AND p.date_of_birth = v_born) THEN
      v_known := v_known + 1;
      CONTINUE;
    END IF;
    v_number := (v_row->>'number')::integer;
    IF v_number IS NULL OR v_number NOT BETWEEN 1 AND 999 OR EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = p_team AND p.squad_number = v_number) THEN
      -- Keep clear of numbers further down the list.
      SELECT min(n) INTO v_number FROM generate_series(1, 999) n WHERE NOT EXISTS (SELECT 1 FROM public.players p WHERE p.team_id = p_team AND p.squad_number = n)
        AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) y WHERE (y->>'number')::integer = n);
    END IF;
    INSERT INTO public.players (team_id, name, date_of_birth, squad_number, type) VALUES (p_team, v_name, v_born, v_number, CASE WHEN (v_row->>'goalkeeper')::boolean THEN 'goalkeeper' ELSE 'outfield' END);
    v_added := v_added + 1;
  END LOOP;
  RETURN jsonb_build_object('added', v_added, 'known', v_known);
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Notices
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  audience text NOT NULL CHECK (audience IN ('families', 'staff', 'everyone')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  link text CHECK (link ~ '^https://[^\s]+$' AND length(link) <= 500),
  agree boolean NOT NULL DEFAULT false,
  whole_academy boolean NOT NULL,
  sent_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sent_by_name text NOT NULL DEFAULT public.my_name(),
  sent_at timestamptz NOT NULL DEFAULT now(),
  taken_down_at timestamptz
);
COMMENT ON COLUMN public.academy_notices.agree IS 'Asks each person to say they agree, for a policy or a code of conduct.';
CREATE INDEX academy_notices_academy_idx ON public.academy_notices (academy_id, sent_at DESC);
-- The squads it went to, when it wasn't the whole academy. Without one, and not for everybody, it reaches nobody.
CREATE TABLE public.academy_notice_squads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notice_id uuid NOT NULL REFERENCES public.academy_notices(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  UNIQUE (notice_id, team_id)
);
CREATE TABLE public.academy_notice_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notice_id uuid NOT NULL REFERENCES public.academy_notices(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  agreed_at timestamptz,
  UNIQUE (notice_id, user_id)
);
CREATE INDEX academy_notice_reads_user_idx ON public.academy_notice_reads (user_id);

CREATE FUNCTION public.notice_players(p_notice uuid)
RETURNS TABLE (player_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id FROM public.academy_notices n JOIN public.academy_squads s ON s.academy_id = n.academy_id JOIN public.players p ON p.team_id = s.team_id
  WHERE n.id = p_notice AND n.audience <> 'staff' AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND (n.whole_academy OR EXISTS (SELECT 1 FROM public.academy_notice_squads x WHERE x.notice_id = n.id AND x.team_id = s.team_id));
$$;
CREATE FUNCTION public.notice_staff(p_notice uuid)
RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH n AS (SELECT * FROM public.academy_notices x WHERE x.id = p_notice AND x.audience <> 'families')
  SELECT ut.user_id FROM n JOIN public.academy_squads s ON s.academy_id = n.academy_id JOIN public.user_teams ut ON ut.team_id = s.team_id
  WHERE NOT ut.through_academy AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
    AND (n.whole_academy OR EXISTS (SELECT 1 FROM public.academy_notice_squads x WHERE x.notice_id = n.id AND x.team_id = s.team_id))
  UNION SELECT ua.user_id FROM n JOIN public.user_academies ua ON ua.academy_id = n.academy_id
  WHERE (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (n.whole_academy OR ua.team_ids IS NULL OR cardinality(ua.team_ids) = 0
    OR EXISTS (SELECT 1 FROM public.academy_notice_squads x WHERE x.notice_id = n.id AND x.team_id = ANY (ua.team_ids)));
$$;
CREATE FUNCTION public.gets_notice(p_notice uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_notices n WHERE n.id = p_notice AND n.taken_down_at IS NULL) AND (
    EXISTS (SELECT 1 FROM public.notice_staff(p_notice) s WHERE s.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_players up JOIN public.notice_players(p_notice) f ON f.player_id = up.player_id WHERE up.user_id = auth.uid()));
$$;
-- Leaders see who has read every notice. A coach sees it for those they sent, while they still coach every squad it went to.
CREATE FUNCTION public.follows_notice(p_notice uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_notices n WHERE n.id = p_notice AND (public.leads_academy(n.academy_id) OR (n.sent_by = auth.uid() AND NOT n.whole_academy
    AND NOT EXISTS (SELECT 1 FROM public.academy_notice_squads x WHERE x.notice_id = n.id AND NOT public.coaches_academy_team(x.team_id)))));
$$;

CREATE FUNCTION public.send_notice(p_academy uuid, p_audience text, p_squads uuid[], p_title text, p_body text, p_link text, p_agree boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_all boolean := COALESCE(cardinality(p_squads), 0) = 0;
  v_id uuid;
BEGIN
  IF NOT public.leads_academy(p_academy) AND (v_all OR p_audience <> 'families' OR EXISTS (SELECT 1 FROM unnest(p_squads) x WHERE NOT public.coaches_academy_team(x))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT v_all AND EXISTS (SELECT 1 FROM unnest(p_squads) x WHERE NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = x AND s.academy_id = p_academy)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_notices (academy_id, audience, title, body, link, agree, sent_by, whole_academy)
  VALUES (p_academy, p_audience, btrim(p_title), btrim(p_body), NULLIF(btrim(p_link), ''), COALESCE(p_agree, false), auth.uid(), v_all) RETURNING id INTO v_id;
  INSERT INTO public.academy_notice_squads (notice_id, team_id) SELECT DISTINCT v_id, x FROM unnest(p_squads) x;
  RETURN v_id;
END;
$$;
CREATE FUNCTION public.take_down_notice(p_notice uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.follows_notice(p_notice) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.academy_notices n SET taken_down_at = COALESCE(n.taken_down_at, now()) WHERE n.id = p_notice;
END;
$$;
-- What the caller has been sent: two months of it, and anything still waiting for a yes.
CREATE FUNCTION public.my_notices()
RETURNS TABLE (id uuid, academy_name text, title text, body text, link text, agree boolean, sent_by_name text, sent_at timestamptz, read_at timestamptz, agreed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT s.academy_id FROM public.user_players up JOIN public.players p ON p.id = up.player_id JOIN public.academy_squads s ON s.team_id = p.team_id WHERE up.user_id = auth.uid()
    UNION SELECT ua.academy_id FROM public.user_academies ua WHERE ua.user_id = auth.uid()
    UNION SELECT s.academy_id FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id WHERE ut.user_id = auth.uid())
  SELECT n.id, a.name, n.title, n.body, n.link, n.agree, n.sent_by_name, n.sent_at, r.read_at, r.agreed_at
  FROM mine m JOIN public.academies a ON a.id = m.academy_id JOIN public.academy_notices n ON n.academy_id = m.academy_id LEFT JOIN public.academy_notice_reads r ON r.notice_id = n.id AND r.user_id = auth.uid()
  WHERE n.taken_down_at IS NULL AND (n.sent_at > now() - interval '60 days' OR (n.agree AND r.agreed_at IS NULL)) AND public.gets_notice(n.id)
  ORDER BY n.sent_at DESC, n.id LIMIT 50;
$$;
CREATE FUNCTION public.read_notice(p_notice uuid, p_agree boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.gets_notice(p_notice) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_notice_reads (notice_id, user_id, agreed_at)
  SELECT n.id, auth.uid(), CASE WHEN n.agree AND p_agree THEN now() END FROM public.academy_notices n WHERE n.id = p_notice
  ON CONFLICT (notice_id, user_id) DO UPDATE SET agreed_at = COALESCE(academy_notice_reads.agreed_at, EXCLUDED.agreed_at);
END;
$$;
-- One line for each player it went to, and one for each member of staff. Never who in the family read it.
CREATE FUNCTION public.notice_progress(p_notice uuid)
RETURNS TABLE (key uuid, person_name text, squad text, linked boolean, read boolean, agreed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, t.name, EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p.id),
    EXISTS (SELECT 1 FROM public.user_players up JOIN public.academy_notice_reads r ON r.user_id = up.user_id AND r.notice_id = p_notice WHERE up.player_id = p.id),
    EXISTS (SELECT 1 FROM public.user_players up JOIN public.academy_notice_reads r ON r.user_id = up.user_id AND r.notice_id = p_notice WHERE up.player_id = p.id AND r.agreed_at IS NOT NULL)
  FROM public.notice_players(p_notice) f JOIN public.players p ON p.id = f.player_id JOIN public.teams t ON t.id = p.team_id WHERE public.follows_notice(p_notice)
  UNION ALL
  SELECT u.id, COALESCE(NULLIF(btrim(u.name), ''), 'Staff'), NULL, true, r.id IS NOT NULL, r.agreed_at IS NOT NULL
  FROM public.notice_staff(p_notice) f JOIN public.profiles u ON u.id = f.user_id LEFT JOIN public.academy_notice_reads r ON r.user_id = u.id AND r.notice_id = p_notice
  WHERE public.follows_notice(p_notice) AND u.id IS DISTINCT FROM (SELECT n.sent_by FROM public.academy_notices n WHERE n.id = p_notice)
  ORDER BY 3 NULLS LAST, 2, 1;
$$;
-- What was sent, and how far it has got. A player counts as reached when anyone linked to them has read it.
CREATE FUNCTION public.notices_sent(p_academy uuid)
RETURNS TABLE (id uuid, audience text, title text, body text, link text, agree boolean, sent_by_name text, sent_at timestamptz, taken_down boolean, squads text[], people integer, reached integer, agreed integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT n.id, n.audience, n.title, n.body, n.link, n.agree, n.sent_by_name, n.sent_at, n.taken_down_at IS NOT NULL,
    (SELECT COALESCE(array_agg(t.name ORDER BY t.name), '{}') FROM public.academy_notice_squads x JOIN public.teams t ON t.id = x.team_id WHERE x.notice_id = n.id),
    c.people, c.reached, c.agreed
  FROM public.academy_notices n CROSS JOIN LATERAL (
    SELECT count(*)::integer AS people, count(*) FILTER (WHERE f.read)::integer AS reached, count(*) FILTER (WHERE f.agreed)::integer AS agreed FROM public.notice_progress(n.id) f) c
  WHERE n.academy_id = p_academy AND n.sent_at > now() - interval '400 days' AND public.follows_notice(n.id) ORDER BY n.sent_at DESC, n.id LIMIT 100;
$$;

-- ---------------------------------------------------------------------------
-- 5. The academy's report
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.academy_report(p_academy uuid, p_from date, p_to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_to date := LEAST(p_to, current_date);
  v_injured integer;
BEGIN
  IF NOT public.leads_academy(p_academy) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_from > v_to OR v_to - p_from > 400 THEN
    RAISE EXCEPTION 'report_dates' USING ERRCODE = '22023';
  END IF;
  SELECT count(DISTINCT i.player_id) INTO v_injured FROM public.injury_record i JOIN public.players p ON p.id = i.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
  WHERE s.academy_id = p_academy AND i.injury_date BETWEEN p_from AND v_to;
  RETURN jsonb_build_object('from', p_from, 'to', v_to,
    'squads', (SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.age NULLS LAST, q.name, q.id), '[]'::jsonb) FROM (
      WITH squad AS (SELECT t.id, t.name, t.age_group, substring(t.age_group FROM '\d{1,2}')::integer AS age FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id WHERE s.academy_id = p_academy),
      member AS (SELECT p.id, p.team_id FROM public.players p JOIN squad ON squad.id = p.team_id WHERE COALESCE(p.status, 'active') NOT IN ('left', 'inactive')),
      session AS (SELECT e.id, e.team_id, r.minutes FROM public.events e JOIN squad ON squad.id = e.team_id LEFT JOIN public.session_registers r ON r.event_id = e.id
        WHERE e.event_type = 'training' AND e.date::date BETWEEN p_from AND v_to)
      SELECT squad.id, squad.name, squad.age,
        (SELECT count(*) FROM member m WHERE m.team_id = squad.id)::integer AS players,
        (SELECT count(*) FROM session x WHERE x.team_id = squad.id)::integer AS sessions,
        (SELECT count(*) FROM session x WHERE x.team_id = squad.id AND x.minutes IS NOT NULL)::integer AS registers,
        (SELECT count(*) FILTER (WHERE y.came) FROM session x JOIN public.session_register_players y ON y.event_id = x.id WHERE x.team_id = squad.id)::integer AS came,
        (SELECT count(*) FROM session x JOIN public.session_register_players y ON y.event_id = x.id WHERE x.team_id = squad.id)::integer AS listed,
        (SELECT COALESCE(sum(x.minutes), 0) FROM session x WHERE x.team_id = squad.id)::integer AS training_minutes,
        (SELECT count(*) FROM session x WHERE x.team_id = squad.id AND x.minutes IS NOT NULL AND (SELECT count(*) FROM public.session_register_staff y WHERE y.event_id = x.id) >= 2)::integer AS two_staff,
        (SELECT count(*) FROM public.events e WHERE e.team_id = squad.id AND e.event_type IN ('match', 'fixture', 'friendly', 'tournament', 'festival') AND e.date::date BETWEEN p_from AND v_to)::integer AS matches,
        (SELECT count(*) FROM public.academy_curriculum c WHERE c.academy_id = p_academy AND c.age_group = 'U' || squad.age AND c.archived_at IS NULL)::integer AS topics,
        (SELECT count(*) FROM public.academy_curriculum c WHERE c.academy_id = p_academy AND c.age_group = 'U' || squad.age AND c.archived_at IS NULL
          AND EXISTS (SELECT 1 FROM public.academy_session_topics y JOIN session x ON x.id = y.event_id WHERE y.topic_id = c.id AND x.team_id = squad.id))::integer AS covered,
        (SELECT count(DISTINCT r.player_id) FROM public.academy_reviews r JOIN member m ON m.id = r.player_id WHERE m.team_id = squad.id AND r.coach_signed_at::date BETWEEN p_from AND v_to)::integer AS reviewed,
        (SELECT count(DISTINCT r.player_id) FROM public.academy_reviews r JOIN member m ON m.id = r.player_id WHERE m.team_id = squad.id AND r.with_parent AND r.coach_signed_at::date BETWEEN p_from AND v_to)::integer AS reviewed_with_parent
      FROM squad) q),
    -- Five players or more, or nothing: a smaller number points at somebody.
    'injuries', CASE WHEN v_injured >= 5 THEN (SELECT jsonb_build_object('injuries', count(*) FILTER (WHERE i.injury_date >= p_from), 'daysMissed',
        sum(GREATEST(0, LEAST(COALESCE(i.resolved_at::date, v_to), v_to) - GREATEST(i.injury_date, p_from))))
      FROM public.injury_record i JOIN public.players p ON p.id = i.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
      WHERE s.academy_id = p_academy AND i.injury_date <= v_to AND (i.resolved_at IS NULL OR i.resolved_at::date >= p_from)) END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Who may do what
-- ---------------------------------------------------------------------------
-- A register is kept for this season and last, and a notice for two years after it was sent.
CREATE FUNCTION public.clear_old_weeks()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.session_registers r USING public.events e WHERE e.id = r.event_id AND e.date::date < current_date - 730;
  DELETE FROM public.academy_week_plans w WHERE w.week_on < current_date - 730;
  DELETE FROM public.academy_notices n WHERE n.sent_at < now() - interval '730 days';
$$;
DO $$
DECLARE
  x text;
BEGIN
  FOREACH x IN ARRAY ARRAY['session_registers', 'session_register_players', 'session_register_staff', 'academy_week_plans', 'academy_notices', 'academy_notice_squads', 'academy_notice_reads'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', x);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', x);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', x);
  END LOOP;
  FOREACH x IN ARRAY ARRAY['session_register(uuid)', 'save_session_register(uuid, integer, uuid[], jsonb, uuid[])', 'academy_registers(uuid, date, date)', 'session_attendance(uuid[])', 'save_week_plan(uuid, date, text, uuid[])',
    'academy_weeks(uuid, date, date)', 'add_squad_players(uuid, jsonb)', 'send_notice(uuid, text, uuid[], text, text, text, boolean)', 'take_down_notice(uuid)', 'my_notices()', 'read_notice(uuid, boolean)', 'notices_sent(uuid)',
    'notice_progress(uuid)', 'academy_report(uuid, date, date)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', x);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', x);
  END LOOP;
  -- Parts of the ones above, which ask who is calling first.
  FOREACH x IN ARRAY ARRAY['takes_register(uuid)', 'register_players(uuid)', 'register_staff(uuid)', 'count_register_minutes(uuid, date)', 'notice_players(uuid)', 'notice_staff(uuid)', 'gets_notice(uuid)', 'follows_notice(uuid)', 'clear_old_weeks()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', x);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', x);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-old-weeks', '17 4 * * *', 'SELECT public.clear_old_weeks()');
  END IF;
END;
$$;
-- None of the tables has a rule: they are read and written through the functions above.
