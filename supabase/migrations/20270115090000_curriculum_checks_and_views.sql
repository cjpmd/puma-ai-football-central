-- What each age group works on, staff qualifications and checks, and two coaches' separate views of a player.
--
-- What is decided here, not on the screens:
--   * the head of academy writes the curriculum, and a coach ticks what a session covered for their own squads only;
--   * a goal points only to the curriculum of the player's own academy;
--   * staff see their own checks, the people who lead the academy see everyone's, and nobody records their own;
--   * a coach reads another coach's view of a player only after giving their own, and then neither can be changed.

-- ---------------------------------------------------------------------------
-- 1. The curriculum
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_curriculum (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  age_group text NOT NULL CHECK (age_group ~ '^U[0-9]{1,2}$'),
  corner text NOT NULL CHECK (corner IN ('technical', 'tactical', 'physical', 'psychological', 'social')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  detail text CHECK (length(detail) <= 600),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
COMMENT ON COLUMN public.academy_curriculum.archived_at IS 'Taken off the list. Sessions and goals that used it keep it.';
CREATE UNIQUE INDEX academy_curriculum_once ON public.academy_curriculum (academy_id, age_group, lower(btrim(title))) WHERE archived_at IS NULL;

CREATE TABLE public.academy_session_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES public.academy_curriculum(id) ON DELETE CASCADE,
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, topic_id)
);
CREATE INDEX academy_session_topics_topic_idx ON public.academy_session_topics (topic_id);

-- What a training session covers: this replaces what was ticked before.
CREATE FUNCTION public.set_session_topics(p_event uuid, p_topics uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy uuid;
BEGIN
  SELECT s.academy_id INTO v_academy FROM public.events e JOIN public.academy_squads s ON s.team_id = e.team_id
  WHERE e.id = p_event AND e.event_type = 'training' AND public.coaches_academy_team(e.team_id);
  IF v_academy IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF cardinality(p_topics) > 40 THEN
    RAISE EXCEPTION 'too_long' USING ERRCODE = '22023';
  END IF;
  -- One taken off the list since can stay on a session that had it, but not be added.
  IF EXISTS (SELECT 1 FROM unnest(p_topics) x WHERE NOT EXISTS (SELECT 1 FROM public.academy_curriculum c WHERE c.id = x AND c.academy_id = v_academy
    AND (c.archived_at IS NULL OR EXISTS (SELECT 1 FROM public.academy_session_topics t WHERE t.event_id = p_event AND t.topic_id = x)))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.academy_session_topics t WHERE t.event_id = p_event AND t.topic_id <> ALL (COALESCE(p_topics, '{}'));
  INSERT INTO public.academy_session_topics (event_id, topic_id) SELECT DISTINCT p_event, x FROM unnest(p_topics) x ON CONFLICT (event_id, topic_id) DO NOTHING;
END;
$$;

-- Training sessions of the squads the caller coaches, with what each covered.
CREATE FUNCTION public.academy_training_topics(p_academy uuid, p_from date, p_to date)
RETURNS TABLE (event_id uuid, team_id uuid, title text, day date, start_time text, topics uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (SELECT s.team_id FROM public.academy_squads s WHERE s.academy_id = p_academy AND public.coaches_academy_team(s.team_id))
  SELECT e.id, e.team_id, e.title, e.date::date, to_char(e.start_time, 'HH24:MI'),
    COALESCE((SELECT array_agg(t.topic_id ORDER BY t.topic_id) FROM public.academy_session_topics t WHERE t.event_id = e.id), '{}')
  FROM mine m JOIN public.events e ON e.team_id = m.team_id
  WHERE e.event_type = 'training' AND e.date::date BETWEEN p_from AND LEAST(p_to, p_from + 400)
  ORDER BY e.date, e.start_time NULLS FIRST, e.id;
$$;

-- The squads the caller coaches, whose age decides which part of the list they work from. Following a squad is not enough.
CREATE FUNCTION public.academy_coached_squads(p_academy uuid)
RETURNS TABLE (team_id uuid, team_name text, age_group text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.name, t.age_group FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id
  WHERE s.academy_id = p_academy AND public.coaches_academy_team(t.id) ORDER BY t.name, t.id;
$$;

ALTER TABLE public.academy_goals ADD COLUMN topic_id uuid REFERENCES public.academy_curriculum(id) ON DELETE SET NULL;
CREATE INDEX academy_goals_topic_idx ON public.academy_goals (topic_id);
CREATE FUNCTION public.academy_goal_topic_fits()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.academy_curriculum c JOIN public.academy_squads s ON s.academy_id = c.academy_id JOIN public.players p ON p.team_id = s.team_id
    WHERE c.id = NEW.topic_id AND p.id = NEW.player_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_goal_topic_fits BEFORE INSERT OR UPDATE OF topic_id ON public.academy_goals FOR EACH ROW WHEN (NEW.topic_id IS NOT NULL)
  EXECUTE FUNCTION public.academy_goal_topic_fits();

-- ---------------------------------------------------------------------------
-- 2. Staff qualifications and checks
-- ---------------------------------------------------------------------------
-- What each association asks, where a rule was found. Empty means none was, and the screen asks for nothing it can't point to.
ALTER TABLE public.academy_rulebooks
  ADD COLUMN wellbeing_years smallint CHECK (wellbeing_years BETWEEN 1 AND 10),
  ADD COLUMN policy_yearly boolean NOT NULL DEFAULT false,
  ADD COLUMN first_aid_needed boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.academy_rulebooks.wellbeing_years IS 'How long child wellbeing training lasts. Scotland: standard 5.4.';
COMMENT ON COLUMN public.academy_rulebooks.policy_yearly IS 'Staff sign the child wellbeing policy every year. Scotland: standard 5.1.';
COMMENT ON COLUMN public.academy_rulebooks.first_aid_needed IS 'Every coach holds current first aid. England: rule 86.';
UPDATE public.academy_rulebooks SET wellbeing_years = 3, policy_yearly = true WHERE framework = 'cas';
UPDATE public.academy_rulebooks SET first_aid_needed = true WHERE framework = 'eppp';

CREATE TABLE public.academy_staff_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  background_on date,
  background_again_on date,
  references_on date,
  wellbeing_on date,
  policy_on date,
  first_aid_until date,
  licence text CHECK (length(licence) <= 120),
  licence_until date,
  -- Set by the daily job once somebody has stopped working here.
  left_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  UNIQUE (academy_id, user_id)
);
COMMENT ON COLUMN public.academy_staff_checks.background_on IS 'The day the club confirmed PVG membership, a DBS check or an AccessNI check. Never what it said.';

-- Everyone who works here for the people who lead it, and themselves for anyone else. A scout who also works here brings what was recorded for scouting.
CREATE FUNCTION public.academy_staff_check_list(p_academy uuid)
RETURNS TABLE (user_id uuid, person_name text, roles text[], coaches boolean, background_on date, background_again_on date, references_on date, wellbeing_on date, policy_on date,
               first_aid_until date, licence text, licence_until date, updated_at timestamptz, updated_by_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT w.user_id, w.person_name, w.roles, w.coaches, GREATEST(c.background_on, s.background_on), c.background_again_on, GREATEST(c.references_on, s.references_on), GREATEST(c.wellbeing_on, s.wellbeing_on),
         c.policy_on, c.first_aid_until, c.licence, c.licence_until, c.updated_at, c.updated_by_name
  FROM public.academy_staff(p_academy) w
  LEFT JOIN public.academy_staff_checks c ON c.academy_id = p_academy AND c.user_id = w.user_id
  LEFT JOIN public.academy_scouts s ON s.academy_id = p_academy AND s.user_id = w.user_id
  WHERE public.leads_academy(p_academy) OR w.user_id = auth.uid()
  ORDER BY w.person_name, w.user_id;
$$;

CREATE FUNCTION public.save_staff_checks(p_academy uuid, p_user uuid, p_background date, p_background_again date, p_references date, p_wellbeing date, p_policy date,
  p_first_aid_until date, p_licence text, p_licence_until date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Nobody signs off their own checks.
  IF NOT public.leads_academy(p_academy) OR p_user = auth.uid() OR NOT EXISTS (SELECT 1 FROM public.academy_staff(p_academy) w WHERE w.user_id = p_user) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF GREATEST(p_background, p_references, p_wellbeing, p_policy) > current_date + 1 THEN
    RAISE EXCEPTION 'check_in_future' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.academy_staff_checks (academy_id, user_id, background_on, background_again_on, references_on, wellbeing_on, policy_on, first_aid_until, licence, licence_until)
  VALUES (p_academy, p_user, p_background, p_background_again, p_references, p_wellbeing, p_policy, p_first_aid_until, NULLIF(btrim(p_licence), ''), p_licence_until)
  ON CONFLICT (academy_id, user_id) DO UPDATE SET background_on = EXCLUDED.background_on, background_again_on = EXCLUDED.background_again_on, references_on = EXCLUDED.references_on,
    wellbeing_on = EXCLUDED.wellbeing_on, policy_on = EXCLUDED.policy_on, first_aid_until = EXCLUDED.first_aid_until, licence = EXCLUDED.licence, licence_until = EXCLUDED.licence_until,
    left_on = NULL, updated_at = now(), updated_by_name = public.my_name();
END;
$$;

-- Checks go six months after somebody stops working here. Until then nobody sees them, and they are there if the person comes back.
CREATE FUNCTION public.clear_old_staff_checks()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH here AS (
    SELECT ua.academy_id, ua.user_id FROM public.user_academies ua WHERE ua.ends_on IS NULL OR ua.ends_on >= current_date
    UNION
    SELECT s.academy_id, ut.user_id FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id
    WHERE ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
  )
  UPDATE public.academy_staff_checks c SET left_on = CASE WHEN EXISTS (SELECT 1 FROM here h WHERE h.academy_id = c.academy_id AND h.user_id = c.user_id) THEN NULL ELSE COALESCE(c.left_on, current_date) END;
  DELETE FROM public.academy_staff_checks c WHERE c.left_on < current_date - 183;
$$;

-- ---------------------------------------------------------------------------
-- 3. Two coaches' views
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.academy_reviews(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  -- One answer for each part of the game, in words. Never numbers, and never added up.
  answers jsonb NOT NULL,
  seen text NOT NULL CHECK (length(btrim(seen)) BETWEEN 1 AND 2000),
  given_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, author_id)
);

CREATE FUNCTION public.give_view(p_review uuid, p_answers jsonb, p_seen text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_review record;
  v_corners text[] := ARRAY['technical', 'tactical', 'physical', 'psychological', 'social'];
BEGIN
  -- Locked, so that two coaches pressing at once can't each think they are first.
  SELECT r.player_id, r.coach_signed_at INTO v_review FROM public.academy_reviews r WHERE r.id = p_review FOR UPDATE;
  -- A coach who is this child's parent gives their view as a parent.
  IF v_review.player_id IS NULL OR NOT public.coaches_academy_player(v_review.player_id) OR public.is_linked_to_player(v_user, v_review.player_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_review.coach_signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'review_closed' USING ERRCODE = '22023';
  END IF;
  -- Theirs can be read as soon as somebody else has given one, so it stays as it was.
  IF EXISTS (SELECT 1 FROM public.academy_views v WHERE v.review_id = p_review AND v.author_id = v_user)
    AND EXISTS (SELECT 1 FROM public.academy_views v WHERE v.review_id = p_review AND v.author_id <> v_user) THEN
    RAISE EXCEPTION 'view_given' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_answers) IS DISTINCT FROM 'object' OR EXISTS (SELECT 1 FROM unnest(v_corners) x WHERE COALESCE(p_answers->>x, '') NOT IN ('now', 'coming', 'strength', 'not_seen')) THEN
    RAISE EXCEPTION 'view_incomplete' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.academy_views (review_id, author_id, author_name, answers, seen)
  VALUES (p_review, v_user, public.my_name(), (SELECT jsonb_object_agg(x, p_answers->>x) FROM unnest(v_corners) x), btrim(p_seen))
  ON CONFLICT (review_id, author_id) DO UPDATE SET answers = EXCLUDED.answers, seen = EXCLUDED.seen, given_at = now();
END;
$$;

-- The caller's own view always. Everyone else's once the caller has given theirs, or the review is signed. Before that, only how many there are.
CREATE FUNCTION public.review_views(p_review uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_review record;
  v_mine boolean;
  v_open boolean;
BEGIN
  SELECT r.player_id, r.coach_signed_at INTO v_review FROM public.academy_reviews r WHERE r.id = p_review;
  IF v_review.player_id IS NULL OR NOT public.coaches_academy_player(v_review.player_id) OR public.is_linked_to_player(v_user, v_review.player_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  v_mine := EXISTS (SELECT 1 FROM public.academy_views v WHERE v.review_id = p_review AND v.author_id = v_user);
  v_open := v_mine OR v_review.coach_signed_at IS NOT NULL;
  RETURN jsonb_build_object('given', v_mine, 'others', (SELECT count(*) FROM public.academy_views v WHERE v.review_id = p_review AND v.author_id <> v_user),
    'views', (SELECT COALESCE(jsonb_agg(jsonb_build_object('mine', v.author_id = v_user, 'author', v.author_name, 'answers', v.answers, 'seen', v.seen, 'at', v.given_at) ORDER BY v.author_id <> v_user, v.given_at), '[]'::jsonb)
      FROM public.academy_views v WHERE v.review_id = p_review AND v_open));
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Who may do what
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  x text;
BEGIN
  FOREACH x IN ARRAY ARRAY['academy_curriculum', 'academy_session_topics', 'academy_staff_checks', 'academy_views'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', x);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', x);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', x);
  END LOOP;
  FOREACH x IN ARRAY ARRAY['set_session_topics(uuid, uuid[])', 'academy_training_topics(uuid, date, date)', 'academy_coached_squads(uuid)', 'academy_staff_check_list(uuid)',
    'save_staff_checks(uuid, uuid, date, date, date, date, date, date, text, date)', 'give_view(uuid, jsonb, text)', 'review_views(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', x);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', x);
  END LOOP;
  REVOKE ALL ON FUNCTION public.clear_old_staff_checks(), public.academy_goal_topic_fits() FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION public.clear_old_staff_checks() TO service_role;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-old-staff-checks', '12 4 * * *', 'SELECT public.clear_old_staff_checks()');
  END IF;
END;
$$;
-- The other three tables have no rule: they are read through the functions above.
CREATE POLICY "academy_curriculum_read" ON public.academy_curriculum FOR SELECT TO authenticated USING (public.is_academy_head(academy_id) OR public.coaches_in_academy(academy_id));
CREATE POLICY "academy_curriculum_insert" ON public.academy_curriculum FOR INSERT TO authenticated WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_curriculum_update" ON public.academy_curriculum FOR UPDATE TO authenticated USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));
GRANT SELECT, INSERT (academy_id, age_group, corner, title, detail), UPDATE (corner, title, detail, archived_at) ON public.academy_curriculum TO authenticated;
GRANT INSERT (topic_id), UPDATE (topic_id) ON public.academy_goals TO authenticated;
