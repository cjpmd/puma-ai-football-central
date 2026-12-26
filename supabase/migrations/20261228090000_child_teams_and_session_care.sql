-- One child in several teams, and the care taken in a training session: heading practice and injury-prevention warm-ups.
--
-- A child who plays for a school, a local club and an academy has a player record in each, and every one of those teams keeps
-- its own: nobody at one club can read what another has written. A parent says which records are the same child. That puts the
-- child together in the family's own app, and nothing more. Minutes and heading practice are shared between the child's teams
-- only once a parent agrees, and only as numbers.

-- ---------------------------------------------------------------------------
-- 1. The same child
-- ---------------------------------------------------------------------------
CREATE TABLE public.joined_children (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shares_time boolean NOT NULL DEFAULT false,
  agreed_by_name text,
  agreed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT joined_children_agreed CHECK (NOT shares_time OR (agreed_by_name IS NOT NULL AND agreed_at IS NOT NULL))
);
CREATE TABLE public.joined_child_records (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  child_id uuid NOT NULL REFERENCES public.joined_children(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX joined_child_records_child ON public.joined_child_records (child_id);

-- A child with one record left is no longer joined to anything.
CREATE OR REPLACE FUNCTION public.tidy_joined_child()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.joined_children c WHERE c.id = OLD.child_id AND (SELECT count(*) FROM public.joined_child_records r WHERE r.child_id = c.id) < 2;
  RETURN NULL;
END;
$$;
CREATE TRIGGER joined_child_records_tidy AFTER DELETE ON public.joined_child_records FOR EACH ROW EXECUTE FUNCTION public.tidy_joined_child();

CREATE OR REPLACE FUNCTION public.join_child_records(p_first uuid, p_second uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_first record;
  v_second record;
  v_child uuid;
  v_other uuid;
BEGIN
  IF p_first = p_second OR NOT public.answers_for_player(p_first) OR NOT public.answers_for_player(p_second) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.players WHERE id IN (p_first, p_second) ORDER BY id FOR UPDATE;
  SELECT team_id, date_of_birth INTO v_first FROM public.players WHERE id = p_first;
  SELECT team_id, date_of_birth INTO v_second FROM public.players WHERE id = p_second;
  IF v_first.date_of_birth IS DISTINCT FROM v_second.date_of_birth THEN
    RAISE EXCEPTION 'birth_dates_differ';
  END IF;
  SELECT child_id INTO v_child FROM public.joined_child_records WHERE player_id = p_first;
  SELECT child_id INTO v_other FROM public.joined_child_records WHERE player_id = p_second;
  IF v_child IS NOT NULL AND v_child = v_other THEN
    RETURN;
  END IF;
  -- Two players in one squad are two children, twins included.
  IF EXISTS (
    SELECT 1 FROM public.players a JOIN public.players b ON b.team_id = a.team_id
    WHERE (a.id = p_first OR a.id IN (SELECT r.player_id FROM public.joined_child_records r WHERE r.child_id = v_child))
      AND (b.id = p_second OR b.id IN (SELECT r.player_id FROM public.joined_child_records r WHERE r.child_id = v_other))) THEN
    RAISE EXCEPTION 'same_team';
  END IF;
  -- Whoever put a child together before must be able to see all of it, or somebody else's agreement would be stretched.
  IF EXISTS (SELECT 1 FROM public.joined_child_records r WHERE r.child_id IN (v_child, v_other) AND NOT public.answers_for_player(r.player_id)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_child IS NULL AND v_other IS NULL THEN
    INSERT INTO public.joined_children DEFAULT VALUES RETURNING id INTO v_child;
    INSERT INTO public.joined_child_records (player_id, child_id) VALUES (p_first, v_child), (p_second, v_child);
  ELSIF v_child IS NOT NULL AND v_other IS NOT NULL THEN
    UPDATE public.joined_child_records SET child_id = v_child WHERE child_id = v_other;
    DELETE FROM public.joined_children WHERE id = v_other;
  ELSE
    v_child := COALESCE(v_child, v_other);
    INSERT INTO public.joined_child_records (player_id, child_id) VALUES (p_first, v_child), (p_second, v_child) ON CONFLICT (player_id) DO NOTHING;
  END IF;
  -- An agreement covers the teams it was given for. With another team in, it is asked for again.
  UPDATE public.joined_children SET shares_time = false, agreed_by_name = NULL, agreed_at = NULL WHERE id = v_child;
END;
$$;
CREATE OR REPLACE FUNCTION public.separate_child_record(p_player uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.answers_for_player(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.joined_child_records WHERE player_id = p_player;
END;
$$;
-- Turning it on takes someone who answers for the child in every team. Any one of them can turn it off.
CREATE OR REPLACE FUNCTION public.share_child_time(p_player uuid, p_share boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_child uuid := (SELECT child_id FROM public.joined_child_records WHERE player_id = p_player);
BEGIN
  IF v_child IS NULL OR NOT public.answers_for_player(p_player)
    OR (p_share AND EXISTS (SELECT 1 FROM public.joined_child_records r WHERE r.child_id = v_child AND NOT public.answers_for_player(r.player_id))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.joined_children SET shares_time = p_share, agreed_by_name = CASE WHEN p_share THEN public.my_name() END, agreed_at = CASE WHEN p_share THEN now() END WHERE id = v_child;
END;
$$;
-- The caller's own players only: another parent's link to a second team is theirs to tell.
CREATE OR REPLACE FUNCTION public.my_joined_children()
RETURNS TABLE (player_id uuid, child_id uuid, shares_time boolean, may_change boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT r.player_id, r.child_id, c.shares_time, public.answers_for_player(r.player_id) FROM public.user_players up JOIN public.joined_child_records r ON r.player_id = up.player_id JOIN public.joined_children c ON c.id = r.child_id
  WHERE up.user_id = auth.uid();
$$;
-- Two of the caller's players with the same name and birthday in different teams are probably one child. Only ever a question for the parent.
CREATE OR REPLACE FUNCTION public.likely_same_children()
RETURNS TABLE (first_id uuid, second_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT DISTINCT p.id, p.team_id, p.date_of_birth, lower(regexp_replace(btrim(p.name), '\s+', ' ', 'g')) AS name, r.child_id
    FROM public.user_players up JOIN public.players p ON p.id = up.player_id LEFT JOIN public.joined_child_records r ON r.player_id = p.id
    WHERE up.user_id = auth.uid() AND COALESCE(p.status, 'active') <> 'left' AND public.answers_for_player(p.id)
  )
  SELECT a.id, b.id FROM mine a JOIN mine b ON b.id > a.id AND b.name = a.name AND b.date_of_birth = a.date_of_birth AND b.team_id <> a.team_id
  WHERE a.child_id IS NULL OR b.child_id IS NULL OR a.child_id <> b.child_id;
$$;
-- Every record of this child, once sharing is agreed; otherwise just this one. Read by other rules, never by an app.
CREATE OR REPLACE FUNCTION public.shared_records(p_player uuid)
RETURNS TABLE (player_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_player
  UNION
  SELECT o.player_id FROM public.joined_child_records r JOIN public.joined_children c ON c.id = r.child_id AND c.shares_time JOIN public.joined_child_records o ON o.child_id = r.child_id WHERE r.player_id = p_player;
$$;

-- As before, with matches for the child's other teams once a parent has agreed.
CREATE OR REPLACE FUNCTION public.academy_ball_time(p_academy uuid)
RETURNS TABLE (player_id uuid, day date, kind text, minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT p.id FROM public.academy_squads s JOIN public.academies a ON a.id = s.academy_id JOIN public.players p ON p.team_id = s.team_id
    WHERE s.academy_id = p_academy AND a.practice_enabled
      AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio', 'education_officer', 'academy_welfare_officer', 'welfare_officer', 'psychologist']))
  ), records AS (SELECT mine.id AS mine_id, r.player_id FROM mine CROSS JOIN LATERAL public.shared_records(mine.id) r)
  SELECT x.player_id, x.day, x.kind, SUM(x.minutes)::integer FROM public.academy_practice x JOIN mine ON mine.id = x.player_id
  WHERE x.day > current_date - 35 GROUP BY 1, 2, 3
  UNION ALL
  SELECT r.mine_id, e.date::date, 'match', SUM(m.minutes_played)::integer FROM public.event_player_stats m JOIN records r ON r.player_id = m.player_id JOIN public.events e ON e.id = m.event_id
  WHERE m.minutes_played > 0 AND e.date::date > current_date - 35 AND e.date::date <= current_date GROUP BY 1, 2
  ORDER BY 1, 2, 3;
$$;
CREATE OR REPLACE FUNCTION public.academy_playing_time(p_academy uuid, p_from date)
RETURNS TABLE (player_id uuid, matches integer, minutes integer, other_team_matches integer, squad_matches integer, squad_minutes integer, possible_minutes integer, positions jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT p.id, p.team_id FROM public.academy_squads s JOIN public.players p ON p.team_id = s.team_id
    WHERE s.academy_id = p_academy AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
      AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']))
  ), records AS (SELECT mine.id AS mine_id, r.player_id FROM mine CROSS JOIN LATERAL public.shared_records(mine.id) r),
  played AS (
    SELECT e.id AS event_id, e.team_id, x.player_id, SUM(x.minutes_played)::integer AS mins FROM public.events e JOIN public.event_player_stats x ON x.event_id = e.id
    WHERE e.date::date BETWEEN p_from AND current_date AND x.minutes_played > 0
      AND (e.team_id IN (SELECT mine.team_id FROM mine) OR x.player_id IN (SELECT records.player_id FROM records)) GROUP BY 1, 2, 3
  ), lengths AS (SELECT event_id, team_id, MAX(mins) AS mins FROM played GROUP BY 1, 2),
  team_totals AS (SELECT team_id, COUNT(*)::integer AS n, SUM(mins)::integer AS mins FROM lengths GROUP BY 1)
  SELECT mine.id,
    (SELECT COUNT(*) FROM played d JOIN records r ON r.player_id = d.player_id WHERE r.mine_id = mine.id)::integer,
    COALESCE((SELECT SUM(d.mins) FROM played d JOIN records r ON r.player_id = d.player_id WHERE r.mine_id = mine.id), 0)::integer,
    (SELECT COUNT(*) FROM played d JOIN records r ON r.player_id = d.player_id WHERE r.mine_id = mine.id AND d.team_id <> mine.team_id)::integer,
    COALESCE(tt.n, 0),
    COALESCE((SELECT SUM(d.mins) FROM played d WHERE d.player_id = mine.id AND d.team_id = mine.team_id), 0)::integer,
    COALESCE(tt.mins, 0),
    COALESCE((SELECT jsonb_agg(jsonb_build_object('position', q.position, 'minutes', q.mins) ORDER BY q.mins DESC, q.position) FROM (
      SELECT x.position, SUM(x.minutes_played)::integer AS mins FROM public.event_player_stats x JOIN public.events e ON e.id = x.event_id
      JOIN records r ON r.player_id = x.player_id WHERE r.mine_id = mine.id AND x.minutes_played > 0 AND e.date::date BETWEEN p_from AND current_date AND COALESCE(btrim(x.position), '') NOT IN ('', 'SUB', 'TBD') GROUP BY 1) q), '[]'::jsonb)
  FROM mine LEFT JOIN team_totals tt ON tt.team_id = mine.team_id;
$$;
CREATE OR REPLACE FUNCTION public.academy_family_growing(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy record;
BEGIN
  IF NOT public.is_linked_to_player(auth.uid(), p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT a.id, a.practice_enabled, a.school_enabled, a.mind_enabled INTO v_academy
  FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id WHERE p.id = p_player;
  IF v_academy.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'practice', CASE WHEN v_academy.practice_enabled THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'kind', x.kind, 'minutes', x.minutes, 'what', x.what) ORDER BY x.day DESC, x.kind), '[]'::jsonb) FROM (
      SELECT q.id::text AS id, q.day, q.kind, q.minutes::integer AS minutes, q.what FROM public.academy_practice q WHERE q.player_id = p_player AND q.day > current_date - 28
      UNION ALL
      SELECT 'match-' || e.id, e.date::date, 'match', SUM(m.minutes_played)::integer, NULLIF(btrim(e.opponent), '') FROM public.event_player_stats m JOIN public.events e ON e.id = m.event_id
      WHERE (m.player_id = p_player OR (m.player_id IN (SELECT r.player_id FROM public.shared_records(p_player) r) AND public.is_linked_to_player(auth.uid(), m.player_id))) AND m.minutes_played > 0 AND e.date::date > current_date - 28 AND e.date::date <= current_date GROUP BY e.id, e.date, e.opponent) x) END,
    'groups', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'day', g.on_day, 'time', to_char(g.starts_at, 'HH24:MI'), 'place', g.place) ORDER BY g.on_day), '[]'::jsonb)
      FROM public.academy_band_players b JOIN public.academy_band_groups g ON g.id = b.group_id WHERE b.player_id = p_player AND g.on_day >= current_date),
    'exams', CASE WHEN v_academy.school_enabled THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'what', x.what, 'from', x.starts_on, 'to', x.ends_on) ORDER BY x.starts_on), '[]'::jsonb)
      FROM public.academy_exams x WHERE x.player_id = p_player AND x.ends_on >= current_date) END,
    'workshops', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'day', w.held_on) ORDER BY w.held_on DESC), '[]'::jsonb)
      FROM public.academy_workshop_players wp JOIN public.academy_workshops w ON w.id = wp.workshop_id WHERE wp.player_id = p_player AND w.held_on > current_date - 365),
    'clips', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'goalId', c.goal_id, 'title', c.title, 'url', c.url, 'startsAt', c.starts_at_seconds, 'question', c.question, 'answer', c.answer) ORDER BY c.created_at DESC), '[]'::jsonb)
      FROM public.academy_goal_clips c JOIN public.academy_goals g ON g.id = c.goal_id WHERE c.player_id = p_player AND c.audience = 'family' AND c.question IS NOT NULL AND g.status <> 'dropped'),
    'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('test', r.test_name, 'unit', r.unit, 'day', r.test_date, 'value', r.value) ORDER BY r.test_name, r.test_date), '[]'::jsonb)
      FROM public.fitness_test_result r WHERE r.player_id = p_player AND r.test_date::date > current_date - 800),
    'milestones', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'day', m.happened_on, 'until', m.ends_on, 'detail', m.detail) ORDER BY m.happened_on DESC), '[]'::jsonb)
      FROM public.academy_milestones m WHERE m.player_id = p_player),
    'mindOn', v_academy.mind_enabled,
    'mind', CASE WHEN v_academy.mind_enabled THEN (SELECT jsonb_build_object('id', f.id, 'skill', f.skill, 'practice', f.practice, 'setBy', f.set_by_name,
        'tries', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', y.day, 'helped', y.helped) ORDER BY y.day DESC), '[]'::jsonb) FROM public.academy_mind_tries y WHERE y.focus_id = f.id))
      FROM public.academy_mind_focus f WHERE f.player_id = p_player AND f.ended_at IS NULL) END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Care taken in a session
-- ---------------------------------------------------------------------------
CREATE TABLE public.session_care (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  -- Headers for each player in heading practice. Null when there is none.
  headers_each smallint CHECK (headers_each BETWEEN 1 AND 99),
  warm_up text CHECK (warm_up IN ('kids', 'plus', 'own')),
  warm_up_done boolean NOT NULL DEFAULT false,
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT session_care_done CHECK (NOT warm_up_done OR warm_up IS NOT NULL)
);
CREATE OR REPLACE FUNCTION public.runs_session(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_global_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id
    WHERE e.id = p_event AND ut.user_id = auth.uid() AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'));
$$;
CREATE OR REPLACE FUNCTION public.sees_session(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.runs_session(p_event) OR EXISTS (SELECT 1 FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id WHERE e.id = p_event AND ut.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.players p ON p.team_id = e.team_id JOIN public.user_players up ON up.player_id = p.id WHERE e.id = p_event AND up.user_id = auth.uid());
$$;
-- This squad's players who have heading practice with another of their teams around the same time. Says which player and which day, never which team.
CREATE OR REPLACE FUNCTION public.heading_elsewhere(p_event uuid)
RETURNS TABLE (player_id uuid, day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT p.id, o.date::date FROM public.events e JOIN public.players p ON p.team_id = e.team_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    CROSS JOIN LATERAL public.shared_records(p.id) r JOIN public.players q ON q.id = r.player_id AND q.team_id <> p.team_id AND COALESCE(q.status, 'active') NOT IN ('left', 'inactive')
    JOIN public.events o ON o.team_id = q.team_id JOIN public.session_care c ON c.event_id = o.id AND c.headers_each IS NOT NULL
  WHERE e.id = p_event AND public.runs_session(p_event) AND o.date::date BETWEEN e.date::date - 31 AND e.date::date + 31;
$$;

-- ---------------------------------------------------------------------------
-- 3. Access
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  f text;
BEGIN
  FOREACH t IN ARRAY ARRAY['joined_children', 'joined_child_records', 'session_care'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['join_child_records(uuid, uuid)', 'separate_child_record(uuid)', 'share_child_time(uuid, boolean)', 'my_joined_children()', 'likely_same_children()',
    'runs_session(uuid)', 'sees_session(uuid)', 'heading_elsewhere(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['shared_records(uuid)', 'tidy_joined_child()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END $$;
-- joined_children and joined_child_records have no policy: they are read and changed through the functions above.
CREATE POLICY "session_care_read" ON public.session_care FOR SELECT TO authenticated USING (public.sees_session(event_id));
CREATE POLICY "session_care_write" ON public.session_care FOR ALL TO authenticated USING (public.runs_session(event_id)) WITH CHECK (public.runs_session(event_id));
GRANT SELECT, INSERT (event_id, headers_each, warm_up, warm_up_done), UPDATE (event_id, headers_each, warm_up, warm_up_done), DELETE ON public.session_care TO authenticated;
CREATE OR REPLACE FUNCTION public.stamp_session_care()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by_name := public.my_name();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_session_care() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER session_care_stamp BEFORE INSERT OR UPDATE ON public.session_care FOR EACH ROW EXECUTE FUNCTION public.stamp_session_care();
