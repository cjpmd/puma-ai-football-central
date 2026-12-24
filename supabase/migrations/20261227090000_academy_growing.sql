-- Academy: time on the ball and playing time, late developers, staff meetings, school, video questions, fitness tests,
-- first-team steps, coach development and mind skills.
--
-- Who sees what is decided here:
--   * a family adds practice outside the club and the coaches add club training. Both see the total;
--   * mixed-age groups and the Futures list are the coaches'. No birth date leaves this file: only an age and a birth quarter;
--   * school notes are for the head of academy, the education officer and the wellbeing officers. Coaches see exam weeks and nothing else;
--   * a coach's own development plan is for that coach and the head of academy. A system administrator cannot open it;
--   * mind skills are practice, like a passing drill. Nothing clinical is stored.
-- Practice, school and mind skills stay switched off until the academy records its signed data protection assessment.

-- ---------------------------------------------------------------------------
-- 1. Switches, roles and who works with a player
-- ---------------------------------------------------------------------------
ALTER TABLE public.academies
  ADD COLUMN IF NOT EXISTS practice_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS school_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mind_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled OR recovery_enabled OR checkins_enabled OR ai_drafts_enabled OR practice_enabled OR school_enabled OR mind_enabled)
    OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

ALTER TABLE public.user_academies DROP CONSTRAINT IF EXISTS user_academies_role_check;
ALTER TABLE public.user_academies ADD CONSTRAINT user_academies_role_check CHECK (role IN (
  'head_of_academy', 'academy_admin', 'academy_coach', 'academy_staff', 'academy_welfare_officer', 'welfare_officer', 'physio', 'scout', 'analyst', 'nutritionist',
  'education_officer', 'psychologist'));

-- The caller holds one of these academy roles for this player's squad.
CREATE OR REPLACE FUNCTION public.has_role_for_player(p_player uuid, p_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id
    WHERE p.id = p_player AND public.has_academy_role(s.academy_id, s.team_id, p_roles));
$$;
CREATE OR REPLACE FUNCTION public.works_with_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.coaches_academy_player(p_player)
    OR public.has_role_for_player(p_player, ARRAY['physio', 'academy_welfare_officer', 'welfare_officer', 'education_officer', 'psychologist']);
$$;
CREATE OR REPLACE FUNCTION public.coaches_in_academy(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.academy_id = p_academy AND public.coaches_academy_team(s.team_id));
$$;
CREATE OR REPLACE FUNCTION public.academy_has(p_player uuid, p_switch text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
    WHERE p.id = p_player AND CASE p_switch WHEN 'practice' THEN a.practice_enabled WHEN 'school' THEN a.school_enabled WHEN 'mind' THEN a.mind_enabled ELSE false END);
$$;

-- As before, with the education officer and the psychologist able to find their players.
CREATE OR REPLACE FUNCTION public.academy_players(p_academy uuid)
RETURNS TABLE (player_id uuid, player_name text, squad_number integer, photo_url text, goalkeeper boolean, team_id uuid,
               team_name text, name_display text, availability text, training_change text, change_until date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, p.squad_number, p.photo_url, p.type = 'goalkeeper', t.id, t.name, t.name_display_option::text, p.availability,
         c.what, c.ends_on
  FROM public.academy_squads s
  JOIN public.teams t ON t.id = s.team_id
  JOIN public.players p ON p.team_id = t.id
  LEFT JOIN LATERAL (
    SELECT tc.what, tc.ends_on FROM public.academy_training_changes tc
    WHERE tc.player_id = p.id AND tc.ended_at IS NULL AND tc.starts_on <= current_date AND tc.ends_on >= current_date
    ORDER BY tc.created_at DESC LIMIT 1
  ) c ON true
  WHERE s.academy_id = p_academy AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND (public.coaches_academy_team(t.id)
      OR public.has_academy_role(s.academy_id, t.id, ARRAY['physio', 'academy_welfare_officer', 'welfare_officer', 'education_officer', 'psychologist']))
  ORDER BY t.name, p.name;
$$;

-- ---------------------------------------------------------------------------
-- 2. Time on the ball, and playing time
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_practice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('club', 'school', 'grassroots', 'home', 'other_sport')),
  minutes smallint NOT NULL CHECK (minutes BETWEEN 1 AND 300),
  what text CHECK (length(what) <= 120),
  added_by_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_practice_player_day ON public.academy_practice (player_id, day);
CREATE UNIQUE INDEX academy_practice_one_club ON public.academy_practice (player_id, day) WHERE kind = 'club';

CREATE OR REPLACE FUNCTION public.save_practice(p_player uuid, p_day date, p_kind text, p_minutes integer, p_what text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Club training comes from the coaches, so it is never counted twice.
  IF p_kind = 'club' OR NOT public.is_linked_to_player(auth.uid(), p_player) OR NOT public.academy_has(p_player, 'practice') THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_day > current_date + 1 OR p_day < current_date - 14 THEN
    RAISE EXCEPTION 'practice_day_range';
  END IF;
  PERFORM 1 FROM public.players WHERE id = p_player FOR UPDATE;
  IF (SELECT COALESCE(SUM(x.minutes), 0) + p_minutes FROM public.academy_practice x WHERE x.player_id = p_player AND x.day = p_day) > 600 THEN
    RAISE EXCEPTION 'practice_too_long';
  END IF;
  INSERT INTO public.academy_practice (player_id, day, kind, minutes, what, added_by_name)
  VALUES (p_player, p_day, p_kind, p_minutes, NULLIF(btrim(p_what), ''), public.my_name());
END;
$$;
CREATE OR REPLACE FUNCTION public.remove_practice(p_practice uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.academy_practice x WHERE x.id = p_practice AND x.kind <> 'club' AND public.is_linked_to_player(auth.uid(), x.player_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;
-- One entry for a squad's session. Saving it again replaces who was there and for how long.
CREATE OR REPLACE FUNCTION public.log_squad_training(p_team uuid, p_day date, p_minutes integer, p_players uuid[])
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  IF NOT public.coaches_academy_team(p_team)
    OR NOT EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.academies a ON a.id = s.academy_id WHERE s.team_id = p_team AND a.practice_enabled) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_day > current_date + 1 OR p_day < current_date - 60 THEN
    RAISE EXCEPTION 'training_day_range';
  END IF;
  DELETE FROM public.academy_practice x USING public.players p WHERE p.id = x.player_id AND p.team_id = p_team AND x.day = p_day AND x.kind = 'club';
  INSERT INTO public.academy_practice (player_id, day, kind, minutes, added_by_name)
  SELECT p.id, p_day, 'club', p_minutes, public.my_name() FROM public.players p WHERE p.team_id = p_team AND p.id = ANY (p_players);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- Minutes a day by kind over the last five weeks, with matches taken from the match records.
CREATE OR REPLACE FUNCTION public.academy_ball_time(p_academy uuid)
RETURNS TABLE (player_id uuid, day date, kind text, minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT p.id FROM public.academy_squads s JOIN public.academies a ON a.id = s.academy_id JOIN public.players p ON p.team_id = s.team_id
    WHERE s.academy_id = p_academy AND a.practice_enabled
      AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio', 'education_officer', 'academy_welfare_officer', 'welfare_officer', 'psychologist']))
  )
  SELECT x.player_id, x.day, x.kind, SUM(x.minutes)::integer FROM public.academy_practice x JOIN mine ON mine.id = x.player_id
  WHERE x.day > current_date - 35 GROUP BY 1, 2, 3
  UNION ALL
  SELECT m.player_id, e.date::date, 'match', SUM(m.minutes_played)::integer FROM public.event_player_stats m JOIN mine ON mine.id = m.player_id JOIN public.events e ON e.id = m.event_id
  WHERE m.minutes_played > 0 AND e.date::date > current_date - 35 AND e.date::date <= current_date GROUP BY 1, 2
  ORDER BY 1, 2, 3;
$$;

-- Season totals. A match lasted as long as the player who was on longest, so nothing depends on how a team sets its match length.
CREATE OR REPLACE FUNCTION public.academy_playing_time(p_academy uuid, p_from date)
RETURNS TABLE (player_id uuid, matches integer, minutes integer, other_team_matches integer, squad_matches integer, squad_minutes integer, possible_minutes integer, positions jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT p.id, p.team_id FROM public.academy_squads s JOIN public.players p ON p.team_id = s.team_id
    WHERE s.academy_id = p_academy AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
      AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']))
  ), played AS (
    SELECT e.id AS event_id, e.team_id, x.player_id, SUM(x.minutes_played)::integer AS mins FROM public.events e JOIN public.event_player_stats x ON x.event_id = e.id
    WHERE e.date::date BETWEEN p_from AND current_date AND x.minutes_played > 0
      AND (e.team_id IN (SELECT mine.team_id FROM mine) OR x.player_id IN (SELECT mine.id FROM mine)) GROUP BY 1, 2, 3
  ), lengths AS (SELECT event_id, team_id, MAX(mins) AS mins FROM played GROUP BY 1, 2),
  team_totals AS (SELECT team_id, COUNT(*)::integer AS n, SUM(mins)::integer AS mins FROM lengths GROUP BY 1)
  SELECT mine.id,
    (SELECT COUNT(*) FROM played d WHERE d.player_id = mine.id)::integer,
    COALESCE((SELECT SUM(d.mins) FROM played d WHERE d.player_id = mine.id), 0)::integer,
    (SELECT COUNT(*) FROM played d WHERE d.player_id = mine.id AND d.team_id <> mine.team_id)::integer,
    COALESCE(tt.n, 0),
    COALESCE((SELECT SUM(d.mins) FROM played d WHERE d.player_id = mine.id AND d.team_id = mine.team_id), 0)::integer,
    COALESCE(tt.mins, 0),
    COALESCE((SELECT jsonb_agg(jsonb_build_object('position', q.position, 'minutes', q.mins) ORDER BY q.mins DESC, q.position) FROM (
      SELECT x.position, SUM(x.minutes_played)::integer AS mins FROM public.event_player_stats x JOIN public.events e ON e.id = x.event_id
      WHERE x.player_id = mine.id AND x.minutes_played > 0 AND e.date::date BETWEEN p_from AND current_date AND COALESCE(btrim(x.position), '') NOT IN ('', 'SUB', 'TBD') GROUP BY 1) q), '[]'::jsonb)
  FROM mine LEFT JOIN team_totals tt ON tt.team_id = mine.team_id;
$$;

-- ---------------------------------------------------------------------------
-- 3. Late developers
-- ---------------------------------------------------------------------------
-- Age in years to one place, and the quarter of the year they were born in. Scottish age groups run from January.
CREATE OR REPLACE FUNCTION public.academy_ages(p_academy uuid)
RETURNS TABLE (player_id uuid, age numeric, quarter integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, ROUND((current_date - p.date_of_birth) / 365.25, 1), EXTRACT(QUARTER FROM p.date_of_birth)::integer
  FROM public.academy_squads s JOIN public.players p ON p.team_id = s.team_id
  WHERE s.academy_id = p_academy AND p.date_of_birth IS NOT NULL AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']));
$$;

CREATE TABLE public.academy_band_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  on_day date NOT NULL,
  starts_at time,
  place text CHECK (length(place) <= 160),
  added_by_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_band_groups_day ON public.academy_band_groups (academy_id, on_day);
CREATE TABLE public.academy_band_players (
  group_id uuid NOT NULL REFERENCES public.academy_band_groups(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, player_id)
);
CREATE INDEX academy_band_players_player ON public.academy_band_players (player_id);

CREATE OR REPLACE FUNCTION public.plan_band_group(p_academy uuid, p_title text, p_day date, p_time time, p_place text, p_players uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF COALESCE(cardinality(p_players), 0) = 0 THEN
    RAISE EXCEPTION 'group_needs_players';
  END IF;
  IF p_day < current_date THEN
    RAISE EXCEPTION 'group_in_past';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_players) x WHERE NOT public.coaches_academy_player(x)
      OR NOT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = x AND s.academy_id = p_academy)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_band_groups (academy_id, title, on_day, starts_at, place, added_by_name)
  VALUES (p_academy, btrim(p_title), p_day, p_time, NULLIF(btrim(p_place), ''), public.my_name()) RETURNING id INTO v_id;
  INSERT INTO public.academy_band_players (group_id, player_id) SELECT DISTINCT v_id, x FROM unnest(p_players) x;
  RETURN v_id;
END;
$$;

-- Players the academy means to be patient with: why, and what they get.
CREATE TABLE public.academy_futures (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  why text NOT NULL CHECK (length(btrim(why)) BETWEEN 1 AND 500),
  support text NOT NULL CHECK (length(btrim(support)) BETWEEN 1 AND 500),
  review_on date NOT NULL,
  family_told_on date,
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 4. Staff meetings: who does what by when
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 300),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_name text NOT NULL,
  due_on date NOT NULL,
  done_at timestamptz,
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_actions_player ON public.academy_actions (player_id);
CREATE INDEX academy_actions_owner ON public.academy_actions (owner_id) WHERE done_at IS NULL;

-- Everyone who works in the academy, once each: its own roles and the squads' own coaches.
CREATE OR REPLACE FUNCTION public.academy_staff(p_academy uuid)
RETURNS TABLE (user_id uuid, person_name text, roles text[], coaches boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH found AS (
    SELECT ua.user_id, ua.role, ua.role IN ('head_of_academy', 'academy_coach') AS coach FROM public.user_academies ua
    WHERE ua.academy_id = p_academy AND ua.role <> 'scout' AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
    UNION ALL
    SELECT ut.user_id, 'academy_coach', true FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id
    WHERE s.academy_id = p_academy AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
  )
  SELECT f.user_id, COALESCE(NULLIF(btrim(p.name), ''), p.email), array_agg(DISTINCT f.role), bool_or(f.coach)
  FROM found f JOIN public.profiles p ON p.id = f.user_id
  WHERE public.is_academy_head(p_academy) OR public.is_academy_member(p_academy, ARRAY['academy_coach', 'academy_staff', 'academy_welfare_officer', 'welfare_officer', 'physio', 'analyst',
    'nutritionist', 'education_officer', 'psychologist']) OR public.coaches_in_academy(p_academy)
  GROUP BY f.user_id, p.name, p.email ORDER BY 2;
$$;

CREATE OR REPLACE FUNCTION public.add_action(p_player uuid, p_body text, p_owner uuid, p_due date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_name text;
BEGIN
  IF NOT public.works_with_player(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT x.person_name INTO v_name FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id
    CROSS JOIN LATERAL public.academy_staff(s.academy_id) x WHERE p.id = p_player AND x.user_id = p_owner;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'owner_not_staff';
  END IF;
  INSERT INTO public.academy_actions (player_id, body, owner_id, owner_name, due_on) VALUES (p_player, btrim(p_body), p_owner, v_name, p_due);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. School and life
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_school_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  noted_on date NOT NULL DEFAULT current_date,
  attendance smallint CHECK (attendance BETWEEN 0 AND 100),
  going text NOT NULL CHECK (going IN ('well', 'some_help', 'needs_help')),
  note text CHECK (length(note) <= 1000),
  author_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_school_notes_player ON public.academy_school_notes (player_id, noted_on);
CREATE TABLE public.academy_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  what text NOT NULL CHECK (length(btrim(what)) BETWEEN 1 AND 120),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_exams_dates CHECK (ends_on BETWEEN starts_on AND starts_on + 60)
);
CREATE INDEX academy_exams_player ON public.academy_exams (player_id, starts_on);
CREATE TABLE public.academy_workshops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  held_on date NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  led_by text CHECK (length(led_by) <= 120),
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_workshops_day ON public.academy_workshops (academy_id, held_on);
CREATE TABLE public.academy_workshop_players (
  workshop_id uuid NOT NULL REFERENCES public.academy_workshops(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  PRIMARY KEY (workshop_id, player_id)
);
CREATE INDEX academy_workshop_players_player ON public.academy_workshop_players (player_id);

CREATE OR REPLACE FUNCTION public.reads_school(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.academy_has(p_player, 'school')
    AND public.has_role_for_player(p_player, ARRAY['head_of_academy', 'academy_admin', 'education_officer', 'academy_welfare_officer', 'welfare_officer']);
$$;
CREATE OR REPLACE FUNCTION public.runs_workshops(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_academy_head(p_academy) OR public.is_academy_member(p_academy, ARRAY['education_officer', 'academy_welfare_officer', 'welfare_officer', 'psychologist']) OR public.coaches_in_academy(p_academy);
$$;
CREATE OR REPLACE FUNCTION public.save_workshop(p_academy uuid, p_day date, p_title text, p_led_by text, p_players uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.runs_workshops(p_academy) OR EXISTS (SELECT 1 FROM unnest(p_players) x WHERE NOT public.works_with_player(x)
      OR NOT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = x AND s.academy_id = p_academy)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_workshops (academy_id, held_on, title, led_by) VALUES (p_academy, p_day, btrim(p_title), NULLIF(btrim(p_led_by), '')) RETURNING id INTO v_id;
  INSERT INTO public.academy_workshop_players (workshop_id, player_id) SELECT DISTINCT v_id, x FROM unnest(p_players) x;
END;
$$;
CREATE OR REPLACE FUNCTION public.save_exam(p_player uuid, p_what text, p_from date, p_to date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.academy_has(p_player, 'school') OR NOT (public.is_linked_to_player(auth.uid(), p_player) OR public.reads_school(p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_exams (player_id, what, starts_on, ends_on) VALUES (p_player, btrim(p_what), p_from, p_to);
END;
$$;
CREATE OR REPLACE FUNCTION public.remove_exam(p_exam uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.academy_exams x WHERE x.id = p_exam AND (public.is_linked_to_player(auth.uid(), x.player_id) OR public.reads_school(x.player_id));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Video: the moment, the position, and a question for the player
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_goal_clips
  ADD COLUMN IF NOT EXISTS position text CHECK (position IN ('goalkeeper', 'defender', 'midfielder', 'forward')),
  ADD COLUMN IF NOT EXISTS moment text CHECK (moment IN ('with_ball', 'without_ball', 'winning_it', 'losing_it', 'set_piece')),
  ADD COLUMN IF NOT EXISTS starts_at_seconds integer CHECK (starts_at_seconds BETWEEN 0 AND 36000),
  ADD COLUMN IF NOT EXISTS question text CHECK (length(question) <= 300),
  ADD COLUMN IF NOT EXISTS answer text CHECK (length(answer) <= 1000),
  ADD COLUMN IF NOT EXISTS answered_by_name text,
  ADD COLUMN IF NOT EXISTS answered_at timestamptz;
CREATE OR REPLACE FUNCTION public.answer_clip(p_clip uuid, p_answer text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF btrim(COALESCE(p_answer, '')) = '' THEN
    RAISE EXCEPTION 'answer_needed';
  END IF;
  UPDATE public.academy_goal_clips c SET answer = btrim(p_answer), answered_by_name = public.my_name(), answered_at = now()
  WHERE c.id = p_clip AND c.audience = 'family' AND c.question IS NOT NULL AND public.is_academy_player(c.player_id) AND public.is_linked_to_player(auth.uid(), c.player_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Fitness tests, in the results table the rest of Origin already uses
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.academy_tests(p_academy uuid)
RETURNS TABLE (player_id uuid, test_name text, unit text, test_date date, value numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.player_id, r.test_name, r.unit, r.test_date::date, r.value::numeric FROM public.academy_squads s JOIN public.players p ON p.team_id = s.team_id
  JOIN public.fitness_test_result r ON r.player_id = p.id
  WHERE s.academy_id = p_academy AND r.test_date::date > current_date - 800
    AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']))
  ORDER BY r.test_date, r.created_at, r.player_id;
$$;
-- A squad's results for one test on one day. p_results is {"player id": number}. Saving again corrects them.
CREATE OR REPLACE FUNCTION public.save_academy_tests(p_day date, p_test text, p_unit text, p_results jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_day > current_date + 1 OR btrim(COALESCE(p_test, '')) = '' OR length(p_test) > 80 OR p_results = '{}'::jsonb THEN
    RAISE EXCEPTION 'test_incomplete';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each_text(p_results) x WHERE NOT (public.coaches_academy_player(x.key::uuid) OR public.treats_academy_player(x.key::uuid))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.fitness_test_result r USING jsonb_each_text(p_results) x WHERE r.player_id = x.key::uuid AND r.test_date::date = p_day AND r.test_name = btrim(p_test);
  INSERT INTO public.fitness_test_result (player_id, test_date, test_name, value, unit)
  SELECT x.key::uuid, p_day, btrim(p_test), x.value::numeric, p_unit FROM jsonb_each_text(p_results) x;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Steps towards the first team
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('trained_up', 'played_up', 'dual_registration', 'loan', 'first_team_training', 'first_team_squad', 'debut', 'international', 'contract')),
  happened_on date NOT NULL,
  ends_on date CHECK (ends_on >= happened_on),
  detail text CHECK (length(detail) <= 200),
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_milestones_player ON public.academy_milestones (player_id, happened_on);

-- ---------------------------------------------------------------------------
-- 9. Coach development
-- ---------------------------------------------------------------------------
-- Not is_academy_head: that lets a system administrator in, and this is between a coach and their own head of academy.
CREATE OR REPLACE FUNCTION public.leads_academy(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin']);
$$;
-- The caller, about themself, while they work in the academy.
CREATE OR REPLACE FUNCTION public.is_me_in_academy(p_academy uuid, p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_user = auth.uid() AND (public.is_academy_member(p_academy)
    OR EXISTS (SELECT 1 FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id WHERE s.academy_id = p_academy AND ut.user_id = p_user
      AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')));
$$;
CREATE TABLE public.academy_coach_plans (
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  season text NOT NULL CHECK (season ~ '^20[0-9]{2}/[0-9]{2}$'),
  working_on text NOT NULL CHECK (length(btrim(working_on)) BETWEEN 1 AND 2000),
  support text CHECK (length(support) <= 1000),
  review_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  PRIMARY KEY (academy_id, user_id, season)
);
CREATE TABLE public.academy_coach_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  on_day date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('observed', 'course', 'visit', 'mentoring', 'reflection')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  hours numeric(4,1) CHECK (hours > 0 AND hours <= 100),
  learned text CHECK (length(learned) <= 2000),
  added_by uuid NOT NULL DEFAULT auth.uid(),
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_coach_log_person ON public.academy_coach_log (academy_id, user_id, on_day);
CREATE OR REPLACE FUNCTION public.save_coach_plan(p_academy uuid, p_user uuid, p_season text, p_working_on text, p_support text, p_review_on date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT (public.is_me_in_academy(p_academy, p_user) OR (public.leads_academy(p_academy) AND EXISTS (SELECT 1 FROM public.academy_staff(p_academy) x WHERE x.user_id = p_user))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_coach_plans AS c (academy_id, user_id, season, working_on, support, review_on)
  VALUES (p_academy, p_user, p_season, btrim(p_working_on), NULLIF(btrim(p_support), ''), p_review_on)
  ON CONFLICT (academy_id, user_id, season) DO UPDATE SET working_on = EXCLUDED.working_on, support = EXCLUDED.support, review_on = EXCLUDED.review_on, updated_at = now(), updated_by_name = public.my_name();
END;
$$;

-- ---------------------------------------------------------------------------
-- 10. Mind skills
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_mind_focus (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  skill text NOT NULL CHECK (skill IN ('goal', 'picture', 'self_talk', 'reset', 'routine', 'focus', 'speak_up')),
  practice text NOT NULL CHECK (length(btrim(practice)) BETWEEN 1 AND 500),
  set_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE UNIQUE INDEX academy_mind_focus_one ON public.academy_mind_focus (player_id) WHERE ended_at IS NULL;
CREATE INDEX academy_mind_focus_player ON public.academy_mind_focus (player_id);
CREATE TABLE public.academy_mind_tries (
  focus_id uuid NOT NULL REFERENCES public.academy_mind_focus(id) ON DELETE CASCADE,
  day date NOT NULL,
  helped text NOT NULL CHECK (helped IN ('yes', 'a_bit', 'not_yet')),
  PRIMARY KEY (focus_id, day)
);
CREATE OR REPLACE FUNCTION public.trains_mind(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.academy_has(p_player, 'mind') AND (public.coaches_academy_player(p_player) OR public.has_role_for_player(p_player, ARRAY['psychologist']));
$$;
CREATE OR REPLACE FUNCTION public.log_mind_try(p_focus uuid, p_day date, p_helped text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.academy_mind_focus f WHERE f.id = p_focus AND f.ended_at IS NULL AND public.academy_has(f.player_id, 'mind') AND public.is_linked_to_player(auth.uid(), f.player_id)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_day > current_date + 1 OR p_day < current_date - 7 THEN
    RAISE EXCEPTION 'day_out_of_range';
  END IF;
  INSERT INTO public.academy_mind_tries (focus_id, day, helped) VALUES (p_focus, p_day, p_helped) ON CONFLICT (focus_id, day) DO UPDATE SET helped = EXCLUDED.helped;
END;
$$;

-- ---------------------------------------------------------------------------
-- 11. What a player and their family see
-- ---------------------------------------------------------------------------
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
      WHERE m.player_id = p_player AND m.minutes_played > 0 AND e.date::date > current_date - 28 AND e.date::date <= current_date GROUP BY e.id, e.date, e.opponent) x) END,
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

-- As before, with steps towards the first team.
CREATE OR REPLACE FUNCTION public.player_passport(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT (public.is_linked_to_player(auth.uid(), p_player) OR public.coaches_academy_player(p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT jsonb_build_object('name', p.name, 'teamName', t.name, 'clubName', c.name,
    'milestones', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', m.kind, 'day', m.happened_on, 'until', m.ends_on, 'detail', m.detail) ORDER BY m.happened_on DESC), '[]'::jsonb)
      FROM public.academy_milestones m WHERE m.player_id = p.id),
    'goals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', g.title, 'corner', g.corner, 'status', g.status, 'since', g.created_at::date) ORDER BY g.status = 'achieved' DESC, g.created_at), '[]'::jsonb)
      FROM public.academy_goals g WHERE g.player_id = p.id AND g.status <> 'dropped'),
    'reviews', (SELECT COALESCE(jsonb_agg(jsonb_build_object('on', r.coach_signed_at, 'agreed', r.agreed, 'coach', r.coach_name) ORDER BY r.coach_signed_at DESC), '[]'::jsonb)
      FROM public.academy_reviews r WHERE r.player_id = p.id AND r.coach_signed_at IS NOT NULL),
    'notes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('body', n.body, 'author', n.author_name, 'at', n.created_at) ORDER BY n.created_at DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.academy_notes x WHERE x.player_id = p.id AND x.audience = 'family' ORDER BY x.created_at DESC LIMIT 20) n))
  FROM public.players p LEFT JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.clubs c ON c.id = t.club_id WHERE p.id = p_player);
END;
$$;

-- Kept no longer than it is useful, and gone once a player has left the academy's squads.
CREATE OR REPLACE FUNCTION public.clear_old_growing()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.academy_practice WHERE day < current_date - 400 OR NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_school_notes WHERE noted_on < current_date - 365 OR NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_exams WHERE ends_on < current_date - 60 OR NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_mind_focus WHERE ended_at < now() - interval '180 days' OR NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_futures WHERE NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_actions WHERE done_at < now() - interval '1 year' OR NOT public.is_academy_player(player_id);
  DELETE FROM public.academy_band_groups WHERE on_day < current_date - 365;
$$;

-- ---------------------------------------------------------------------------
-- 12. Access
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  f text;
BEGIN
  FOREACH t IN ARRAY ARRAY['academy_practice', 'academy_band_groups', 'academy_band_players', 'academy_futures', 'academy_actions', 'academy_school_notes', 'academy_exams', 'academy_workshops',
    'academy_workshop_players', 'academy_milestones', 'academy_coach_plans', 'academy_coach_log', 'academy_mind_focus', 'academy_mind_tries']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['has_role_for_player(uuid, text[])', 'works_with_player(uuid)', 'coaches_in_academy(uuid)', 'academy_has(uuid, text)', 'save_practice(uuid, date, text, integer, text)',
    'remove_practice(uuid)', 'log_squad_training(uuid, date, integer, uuid[])', 'academy_ball_time(uuid)', 'academy_playing_time(uuid, date)', 'academy_ages(uuid)',
    'plan_band_group(uuid, text, date, time, text, uuid[])', 'academy_staff(uuid)', 'add_action(uuid, text, uuid, date)', 'reads_school(uuid)', 'runs_workshops(uuid)',
    'save_workshop(uuid, date, text, text, uuid[])', 'save_exam(uuid, text, date, date)', 'remove_exam(uuid)', 'answer_clip(uuid, text)', 'academy_tests(uuid)', 'save_academy_tests(date, text, text, jsonb)',
    'leads_academy(uuid)', 'is_me_in_academy(uuid, uuid)', 'save_coach_plan(uuid, uuid, text, text, text, date)', 'trains_mind(uuid)', 'log_mind_try(uuid, date, text)', 'academy_family_growing(uuid)',
    'academy_players(uuid)', 'player_passport(uuid)']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  REVOKE ALL ON FUNCTION public.clear_old_growing() FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.clear_old_growing() TO service_role;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-old-growing', '57 3 * * *', 'SELECT public.clear_old_growing()');
  END IF;
END;
$$;

-- academy_practice has no policy: it is read through academy_ball_time and academy_family_growing.
CREATE POLICY "academy_band_groups_read" ON public.academy_band_groups FOR SELECT TO authenticated USING (public.coaches_in_academy(academy_id));
CREATE POLICY "academy_band_groups_delete" ON public.academy_band_groups FOR DELETE TO authenticated USING (public.coaches_in_academy(academy_id));
CREATE POLICY "academy_band_players_read" ON public.academy_band_players FOR SELECT TO authenticated USING (public.coaches_academy_player(player_id));
CREATE POLICY "academy_futures_coach" ON public.academy_futures FOR ALL TO authenticated USING (public.coaches_academy_player(player_id)) WITH CHECK (public.coaches_academy_player(player_id));
CREATE POLICY "academy_actions_read" ON public.academy_actions FOR SELECT TO authenticated USING (public.works_with_player(player_id));
CREATE POLICY "academy_actions_update" ON public.academy_actions FOR UPDATE TO authenticated USING (public.works_with_player(player_id)) WITH CHECK (public.works_with_player(player_id));
CREATE POLICY "academy_actions_delete" ON public.academy_actions FOR DELETE TO authenticated USING (public.works_with_player(player_id));
CREATE POLICY "academy_school_notes_read" ON public.academy_school_notes FOR SELECT TO authenticated USING (public.reads_school(player_id));
CREATE POLICY "academy_school_notes_insert" ON public.academy_school_notes FOR INSERT TO authenticated WITH CHECK (public.reads_school(player_id));
CREATE POLICY "academy_school_notes_delete" ON public.academy_school_notes FOR DELETE TO authenticated USING (public.reads_school(player_id));
CREATE POLICY "academy_exams_read" ON public.academy_exams FOR SELECT TO authenticated USING (public.academy_has(player_id, 'school') AND public.works_with_player(player_id));
CREATE POLICY "academy_workshops_read" ON public.academy_workshops FOR SELECT TO authenticated USING (public.runs_workshops(academy_id));
CREATE POLICY "academy_workshops_delete" ON public.academy_workshops FOR DELETE TO authenticated USING (public.is_academy_head(academy_id) OR public.is_academy_member(academy_id, ARRAY['education_officer']));
CREATE POLICY "academy_workshop_players_read" ON public.academy_workshop_players FOR SELECT TO authenticated USING (public.works_with_player(player_id));
CREATE POLICY "academy_milestones_coach" ON public.academy_milestones FOR ALL TO authenticated USING (public.coaches_academy_player(player_id)) WITH CHECK (public.coaches_academy_player(player_id));
CREATE POLICY "academy_coach_plans_read" ON public.academy_coach_plans FOR SELECT TO authenticated USING (public.leads_academy(academy_id) OR public.is_me_in_academy(academy_id, user_id));
CREATE POLICY "academy_coach_log_read" ON public.academy_coach_log FOR SELECT TO authenticated USING (public.leads_academy(academy_id) OR public.is_me_in_academy(academy_id, user_id));
-- Being observed is written by whoever watched; the rest is the coach's own.
CREATE POLICY "academy_coach_log_insert" ON public.academy_coach_log FOR INSERT TO authenticated
  WITH CHECK (CASE WHEN kind = 'observed' THEN public.leads_academy(academy_id) AND EXISTS (SELECT 1 FROM public.academy_staff(academy_id) x WHERE x.user_id = academy_coach_log.user_id)
    ELSE public.is_me_in_academy(academy_id, user_id) END);
CREATE POLICY "academy_coach_log_delete" ON public.academy_coach_log FOR DELETE TO authenticated USING (added_by = (SELECT auth.uid()));
CREATE POLICY "academy_mind_focus_staff" ON public.academy_mind_focus FOR ALL TO authenticated USING (public.trains_mind(player_id)) WITH CHECK (public.trains_mind(player_id));
CREATE POLICY "academy_mind_tries_read" ON public.academy_mind_tries FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.academy_mind_focus f WHERE f.id = focus_id AND public.trains_mind(f.player_id)));

GRANT SELECT, DELETE ON public.academy_band_groups TO authenticated;
GRANT SELECT ON public.academy_band_players TO authenticated;
GRANT SELECT, INSERT (player_id, why, support, review_on, family_told_on), UPDATE (why, support, review_on, family_told_on), DELETE ON public.academy_futures TO authenticated;
GRANT SELECT, UPDATE (done_at, due_on), DELETE ON public.academy_actions TO authenticated;
GRANT SELECT, INSERT (player_id, noted_on, attendance, going, note), DELETE ON public.academy_school_notes TO authenticated;
GRANT SELECT ON public.academy_exams TO authenticated;
GRANT SELECT, DELETE ON public.academy_workshops TO authenticated;
GRANT SELECT ON public.academy_workshop_players TO authenticated;
GRANT SELECT, INSERT (player_id, kind, happened_on, ends_on, detail), DELETE ON public.academy_milestones TO authenticated;
GRANT SELECT ON public.academy_coach_plans TO authenticated;
GRANT SELECT, INSERT (academy_id, user_id, on_day, kind, title, hours, learned), DELETE ON public.academy_coach_log TO authenticated;
GRANT SELECT, INSERT (player_id, skill, practice), UPDATE (ended_at) ON public.academy_mind_focus TO authenticated;
GRANT SELECT ON public.academy_mind_tries TO authenticated;
GRANT INSERT (goal_id, player_id, title, url, audience, position, moment, starts_at_seconds, question) ON public.academy_goal_clips TO authenticated;
