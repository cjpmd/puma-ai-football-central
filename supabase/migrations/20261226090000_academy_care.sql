-- Academy care: getting back from injury, food, daily check-ins, clips on goals, next season, and support for players who leave.
--
-- Who sees what is decided here:
--   * a recovery plan is for the physio, and once shared, for the player and their family. Coaches still see only what to change in training;
--   * a daily check-in is for the physio. A coach or wellbeing officer sees only that a player wants a word with them;
--   * families see a food guide only once a named nutritionist has approved the words they are reading;
--   * next season's decisions are for the head of academy, and support after leaving for the head and the wellbeing officers.
-- Recovery plans, check-ins and drafted reviews stay switched off until the academy records its signed data protection assessment.

-- ---------------------------------------------------------------------------
-- 1. Switches and a role
-- ---------------------------------------------------------------------------
ALTER TABLE public.academies
  ADD COLUMN IF NOT EXISTS recovery_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS checkins_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_drafts_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled OR recovery_enabled OR checkins_enabled OR ai_drafts_enabled)
    OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

ALTER TABLE public.user_academies DROP CONSTRAINT IF EXISTS user_academies_role_check;
ALTER TABLE public.user_academies ADD CONSTRAINT user_academies_role_check CHECK (role IN (
  'head_of_academy', 'academy_admin', 'academy_coach', 'academy_staff', 'academy_welfare_officer', 'welfare_officer', 'physio', 'scout', 'analyst', 'nutritionist'));

-- ---------------------------------------------------------------------------
-- 2. Getting back from injury
-- ---------------------------------------------------------------------------
ALTER TABLE public.injury_record ADD COLUMN IF NOT EXISTS symptom_free_since date;
COMMENT ON COLUMN public.injury_record.symptom_free_since IS 'Concussion only: the first day with no symptoms at rest. Emptied when symptoms come back.';

-- UK concussion guidelines: 14 days without symptoms before full contact training, and no match before day 21.
CREATE OR REPLACE FUNCTION public.concussion_takes_its_time()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_clear boolean;
BEGIN
  IF NEW.injury_type <> 'Concussion' AND (TG_OP = 'INSERT' OR OLD.injury_type <> 'Concussion') THEN
    RETURN NEW;
  END IF;
  IF NOT public.is_academy_player(NEW.player_id) THEN
    RETURN NEW;
  END IF;
  -- Counted from the first record: neither the day nor the diagnosis moves to shorten the wait.
  IF TG_OP = 'UPDATE' AND OLD.injury_type = 'Concussion' AND (NEW.injury_type <> 'Concussion' OR NEW.injury_date < OLD.injury_date) THEN
    RAISE EXCEPTION 'concussion_fixed';
  END IF;
  IF NEW.symptom_free_since IS NOT NULL AND (NEW.symptom_free_since < NEW.injury_date OR NEW.symptom_free_since > current_date) THEN
    RAISE EXCEPTION 'concussion_dates';
  END IF;
  v_clear := NEW.symptom_free_since IS NOT NULL AND NEW.symptom_free_since <= current_date - 14;
  IF NEW.rtp_phase >= 5 AND NOT v_clear AND (TG_OP = 'INSERT' OR OLD.rtp_phase < 5) THEN
    RAISE EXCEPTION 'concussion_14_days';
  END IF;
  IF NEW.resolved_at IS NOT NULL AND (NOT v_clear OR NEW.injury_date > current_date - 21) AND (TG_OP = 'INSERT' OR OLD.resolved_at IS NULL) THEN
    RAISE EXCEPTION 'concussion_21_days';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS concussion_takes_its_time ON public.injury_record;
CREATE TRIGGER concussion_takes_its_time BEFORE INSERT OR UPDATE ON public.injury_record FOR EACH ROW EXECUTE FUNCTION public.concussion_takes_its_time();

CREATE TABLE public.recovery_plans (
  injury_id uuid PRIMARY KEY REFERENCES public.injury_record(id) ON DELETE CASCADE,
  summary text NOT NULL CHECK (length(btrim(summary)) BETWEEN 1 AND 2000),
  aim text CHECK (length(aim) <= 300),
  next_on date,
  next_time time,
  next_place text CHECK (length(next_place) <= 200),
  contact_name text CHECK (length(contact_name) <= 120),
  contact_phone text CHECK (length(contact_phone) <= 40),
  shared_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.recovery_plans.summary IS 'What is wrong and what happens next, in words for the player and their family.';

CREATE TABLE public.recovery_exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  injury_id uuid NOT NULL REFERENCES public.injury_record(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  how text CHECK (length(how) <= 1000),
  link text CHECK (link ~ '^https://' AND length(link) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE INDEX recovery_exercises_injury ON public.recovery_exercises (injury_id);

-- What the player or a parent says about a day. Written through log_recovery_day alone.
CREATE TABLE public.recovery_days (
  injury_id uuid NOT NULL REFERENCES public.injury_record(id) ON DELETE CASCADE,
  day date NOT NULL,
  done text NOT NULL CHECK (done IN ('all', 'some', 'none')),
  pain smallint NOT NULL CHECK (pain BETWEEN 0 AND 10),
  note text CHECK (length(note) <= 500),
  written_by_name text NOT NULL,
  written_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (injury_id, day)
);

CREATE OR REPLACE FUNCTION public.treats_injury(p_injury uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.injury_record i JOIN public.players p ON p.id = i.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
    JOIN public.academies a ON a.id = s.academy_id
    WHERE i.id = p_injury AND a.recovery_enabled AND public.treats_academy_player(i.player_id));
$$;

CREATE OR REPLACE FUNCTION public.log_recovery_day(p_injury uuid, p_day date, p_done text, p_pain integer, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.injury_record i JOIN public.recovery_plans r ON r.injury_id = i.id AND r.shared_at IS NOT NULL
    JOIN public.players p ON p.id = i.player_id JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
    WHERE i.id = p_injury AND i.resolved_at IS NULL AND a.recovery_enabled AND public.is_linked_to_player(auth.uid(), i.player_id)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  -- A week back, so a missed evening can be filled in. A day ahead covers phones east of the server.
  IF p_day > current_date + 1 OR p_day < current_date - 7 THEN
    RAISE EXCEPTION 'day_out_of_range';
  END IF;
  INSERT INTO public.recovery_days AS d (injury_id, day, done, pain, note, written_by_name)
  VALUES (p_injury, p_day, p_done, p_pain, NULLIF(btrim(p_note), ''), public.my_name())
  ON CONFLICT (injury_id, day) DO UPDATE SET done = EXCLUDED.done, pain = EXCLUDED.pain, note = EXCLUDED.note, written_by_name = EXCLUDED.written_by_name, written_at = now();
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Food guides
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_food_guides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  moment text NOT NULL CHECK (moment IN ('every_day', 'before_training', 'match_day', 'afterwards', 'drinks', 'travel', 'fasting', 'injured', 'supplements', 'help')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 6000),
  approved_by text,
  approved_qualification text,
  approved_on date,
  review_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  CHECK ((approved_on IS NULL) = (approved_by IS NULL) AND (approved_on IS NULL) = (approved_qualification IS NULL))
);
CREATE INDEX academy_food_guides_academy ON public.academy_food_guides (academy_id);

CREATE OR REPLACE FUNCTION public.writes_food_guides(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_academy_head(p_academy) OR public.is_academy_member(p_academy, ARRAY['nutritionist']);
$$;

-- An approval is for the words that were read. Changing them takes it away.
CREATE OR REPLACE FUNCTION public.food_guide_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (NEW.title, NEW.body, NEW.moment) IS DISTINCT FROM (OLD.title, OLD.body, OLD.moment) THEN
    NEW.approved_by := NULL; NEW.approved_qualification := NULL; NEW.approved_on := NULL; NEW.review_on := NULL;
    NEW.updated_at := now(); NEW.updated_by_name := public.my_name();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER food_guide_changed BEFORE UPDATE ON public.academy_food_guides FOR EACH ROW EXECUTE FUNCTION public.food_guide_changed();

-- p_read_at is when the words being approved were last changed, so nobody approves an edit they haven't seen.
CREATE OR REPLACE FUNCTION public.approve_food_guide(p_guide uuid, p_read_at timestamptz, p_name text, p_qualification text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_guide public.academy_food_guides;
BEGIN
  SELECT * INTO v_guide FROM public.academy_food_guides WHERE id = p_guide FOR UPDATE;
  IF v_guide.id IS NULL OR NOT public.writes_food_guides(v_guide.academy_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_guide.updated_at IS DISTINCT FROM p_read_at THEN
    RAISE EXCEPTION 'guide_changed';
  END IF;
  IF btrim(COALESCE(p_name, '')) = '' OR btrim(COALESCE(p_qualification, '')) = '' THEN
    RAISE EXCEPTION 'nutritionist_needed';
  END IF;
  UPDATE public.academy_food_guides SET approved_by = btrim(p_name), approved_qualification = btrim(p_qualification), approved_on = current_date,
    review_on = (current_date + interval '1 year')::date WHERE id = p_guide;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Daily check-ins
-- ---------------------------------------------------------------------------
CREATE TABLE public.checkin_agreements (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  agreed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  agreed_by_name text NOT NULL,
  agreed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  day date NOT NULL,
  -- 1 is the hardest day and 5 the best, for every question.
  sleep smallint NOT NULL CHECK (sleep BETWEEN 1 AND 5),
  energy smallint NOT NULL CHECK (energy BETWEEN 1 AND 5),
  body smallint NOT NULL CHECK (body BETWEEN 1 AND 5),
  mood smallint NOT NULL CHECK (mood BETWEEN 1 AND 5),
  talk_to text CHECK (talk_to IN ('coach', 'physio', 'officer')),
  seen_at timestamptz,
  seen_by_name text,
  written_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, day)
);

CREATE OR REPLACE FUNCTION public.takes_checkins(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
    WHERE p.id = p_player AND a.checkins_enabled);
$$;

-- A parent agrees for a child, a player for themselves at 18. Withdrawing deletes what was written.
CREATE OR REPLACE FUNCTION public.agree_to_checkins(p_player uuid, p_agree boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.answers_for_player(p_player) OR (p_agree AND NOT public.takes_checkins(p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_agree THEN
    INSERT INTO public.checkin_agreements (player_id, agreed_by, agreed_by_name) VALUES (p_player, auth.uid(), public.my_name()) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.checkin_agreements WHERE player_id = p_player;
    DELETE FROM public.checkins WHERE player_id = p_player;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_checkin(p_player uuid, p_day date, p_sleep integer, p_energy integer, p_body integer, p_mood integer, p_talk_to text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_linked_to_player(auth.uid(), p_player) OR NOT public.takes_checkins(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.checkin_agreements c WHERE c.player_id = p_player) THEN
    RAISE EXCEPTION 'checkin_agreement_needed';
  END IF;
  IF p_day NOT BETWEEN current_date - 1 AND current_date + 1 THEN
    RAISE EXCEPTION 'day_out_of_range';
  END IF;
  IF p_talk_to = 'physio' AND NOT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.user_academies ua ON ua.academy_id = s.academy_id
      WHERE p.id = p_player AND ua.role = 'physio' AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (ua.team_ids IS NULL OR p.team_id = ANY (ua.team_ids)))
    OR p_talk_to = 'officer' AND NOT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.user_academies ua ON ua.academy_id = s.academy_id
      WHERE p.id = p_player AND ua.role IN ('academy_welfare_officer', 'welfare_officer') AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)) THEN
    RAISE EXCEPTION 'nobody_to_talk_to';
  END IF;
  -- Asking for a word again after somebody saw the first request is a new request.
  INSERT INTO public.checkins AS c (player_id, day, sleep, energy, body, mood, talk_to) VALUES (p_player, p_day, p_sleep, p_energy, p_body, p_mood, p_talk_to)
  ON CONFLICT (player_id, day) DO UPDATE SET sleep = EXCLUDED.sleep, energy = EXCLUDED.energy, body = EXCLUDED.body, mood = EXCLUDED.mood,
    seen_at = CASE WHEN c.talk_to IS DISTINCT FROM EXCLUDED.talk_to THEN NULL ELSE c.seen_at END,
    seen_by_name = CASE WHEN c.talk_to IS DISTINCT FROM EXCLUDED.talk_to THEN NULL ELSE c.seen_by_name END,
    talk_to = EXCLUDED.talk_to, written_at = now();
END;
$$;

-- The one answer to who hears a request for a word.
CREATE OR REPLACE FUNCTION public.hears_player(p_player uuid, p_who text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE p_who
    WHEN 'physio' THEN public.treats_academy_player(p_player)
    WHEN 'officer' THEN public.safeguards_player(p_player)
    WHEN 'coach' THEN public.coaches_academy_player(p_player) AND NOT public.is_global_admin(auth.uid())
    ELSE false END;
$$;

CREATE OR REPLACE FUNCTION public.academy_checkins(p_academy uuid)
RETURNS TABLE (id uuid, player_id uuid, day date, sleep integer, energy integer, body integer, mood integer, talk_to text, seen_at timestamptz, seen_by_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, c.player_id, c.day,
    CASE WHEN x.physio THEN c.sleep::integer END, CASE WHEN x.physio THEN c.energy::integer END,
    CASE WHEN x.physio THEN c.body::integer END, CASE WHEN x.physio THEN c.mood::integer END,
    CASE WHEN x.heard THEN c.talk_to END, CASE WHEN x.heard THEN c.seen_at END, CASE WHEN x.heard THEN c.seen_by_name END
  FROM public.checkins c JOIN public.players p ON p.id = c.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
  JOIN public.academies a ON a.id = s.academy_id AND a.checkins_enabled
  CROSS JOIN LATERAL (SELECT public.treats_academy_player(c.player_id) AS physio, public.hears_player(c.player_id, c.talk_to) AS heard) x
  WHERE s.academy_id = p_academy AND (x.physio OR x.heard)
  ORDER BY c.day DESC, c.written_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.saw_checkin(p_checkin uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.checkins c SET seen_at = now(), seen_by_name = public.my_name()
  WHERE c.id = p_checkin AND c.seen_at IS NULL AND public.hears_player(c.player_id, c.talk_to);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Clips on goals
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_goal_clips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL,
  player_id uuid NOT NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  url text NOT NULL CHECK (url ~ '^https://' AND length(url) <= 500),
  audience text NOT NULL DEFAULT 'family' CHECK (audience IN ('family', 'staff')),
  added_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (goal_id, player_id) REFERENCES public.academy_goals(id, player_id) ON DELETE CASCADE
);
CREATE INDEX academy_goal_clips_player ON public.academy_goal_clips (player_id);

-- ---------------------------------------------------------------------------
-- 6. Next season, and support for those who leave
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.heads_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id
    WHERE p.id = p_player AND public.is_academy_member(s.academy_id, ARRAY['head_of_academy', 'academy_admin']));
$$;
CREATE TABLE public.academy_pathway (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  season text NOT NULL CHECK (season ~ '^20[0-9]{2}/[0-9]{2}$'),
  plan text NOT NULL DEFAULT 'deciding' CHECK (plan IN ('deciding', 'stay', 'move_up', 'leave')),
  next_step text CHECK (length(next_step) <= 500),
  tell_by date,
  told_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  PRIMARY KEY (player_id, season),
  CHECK (told_on IS NULL OR plan <> 'deciding')
);

CREATE OR REPLACE FUNCTION public.runs_aftercare(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin', 'academy_welfare_officer', 'welfare_officer']);
$$;
CREATE TABLE public.academy_aftercare (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  player_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
  -- Kept here because the player leaves the squad, and staff lose sight of them there.
  player_name text NOT NULL,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 1 AND 120),
  contact_details text NOT NULL CHECK (length(btrim(contact_details)) BETWEEN 1 AND 200),
  owner_name text NOT NULL CHECK (length(btrim(owner_name)) BETWEEN 1 AND 120),
  left_on date NOT NULL,
  ends_on date NOT NULL,
  next_place text CHECK (length(next_place) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.academy_aftercare_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aftercare_id uuid NOT NULL REFERENCES public.academy_aftercare(id) ON DELETE CASCADE,
  due_on date NOT NULL,
  done_on date,
  note text CHECK (length(note) <= 1000),
  done_by_name text
);
CREATE INDEX academy_aftercare_calls_due ON public.academy_aftercare_calls (aftercare_id, due_on);

CREATE OR REPLACE FUNCTION public.start_aftercare(p_player uuid, p_left_on date, p_contact_name text, p_contact_details text, p_owner_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.heads_academy_player(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.academy_aftercare c WHERE c.player_id = p_player AND c.ends_on >= current_date) THEN
    RAISE EXCEPTION 'aftercare_started';
  END IF;
  INSERT INTO public.academy_aftercare (academy_id, player_id, player_name, contact_name, contact_details, owner_name, left_on, ends_on)
  SELECT s.academy_id, p.id, p.name, btrim(p_contact_name), btrim(p_contact_details), btrim(p_owner_name), p_left_on, (p_left_on + interval '3 years')::date
  FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = p_player RETURNING id INTO v_id;
  INSERT INTO public.academy_aftercare_calls (aftercare_id, due_on)
  SELECT v_id, (p_left_on + step)::date FROM unnest(ARRAY[interval '2 weeks', '3 months', '6 months', '1 year', '2 years', '3 years']) step;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_old_care()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.checkins WHERE day < current_date - 28;
  DELETE FROM public.academy_aftercare WHERE ends_on < current_date - 90;
$$;

-- ---------------------------------------------------------------------------
-- 7. What a family sees
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.academy_family_care(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy record;
BEGIN
  IF NOT public.is_linked_to_player(auth.uid(), p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT a.id, a.recovery_enabled, a.checkins_enabled INTO v_academy
  FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id WHERE p.id = p_player;
  IF v_academy.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'recovery', CASE WHEN v_academy.recovery_enabled THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('injuryId', i.id, 'concussion', i.injury_type = 'Concussion', 'step', i.rtp_phase,
        'injuredOn', i.injury_date, 'symptomFreeSince', i.symptom_free_since, 'summary', r.summary, 'aim', r.aim,
        'nextOn', r.next_on, 'nextTime', to_char(r.next_time, 'HH24:MI'), 'nextPlace', r.next_place, 'contactName', r.contact_name, 'contactPhone', r.contact_phone,
        'exercises', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'how', e.how, 'link', e.link) ORDER BY e.created_at), '[]'::jsonb)
          FROM public.recovery_exercises e WHERE e.injury_id = i.id AND e.ended_at IS NULL),
        'days', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', d.day, 'done', d.done, 'pain', d.pain, 'note', d.note) ORDER BY d.day DESC), '[]'::jsonb)
          FROM public.recovery_days d WHERE d.injury_id = i.id AND d.day >= current_date - 14)) ORDER BY i.injury_date DESC), '[]'::jsonb)
      FROM public.injury_record i JOIN public.recovery_plans r ON r.injury_id = i.id AND r.shared_at IS NOT NULL
      WHERE i.player_id = p_player AND i.resolved_at IS NULL) ELSE '[]'::jsonb END,
    'food', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', f.id, 'moment', f.moment, 'title', f.title, 'body', f.body, 'approvedBy', f.approved_by, 'qualification', f.approved_qualification,
        'approvedOn', f.approved_on) ORDER BY f.title), '[]'::jsonb) FROM public.academy_food_guides f WHERE f.academy_id = v_academy.id AND f.approved_on IS NOT NULL),
    'checkin', CASE WHEN v_academy.checkins_enabled THEN jsonb_build_object(
      'agreed', EXISTS (SELECT 1 FROM public.checkin_agreements c WHERE c.player_id = p_player), 'mayAgree', public.answers_for_player(p_player),
      'latest', (SELECT jsonb_build_object('day', c.day, 'sleep', c.sleep, 'energy', c.energy, 'body', c.body, 'mood', c.mood, 'talkTo', c.talk_to, 'seenBy', c.seen_by_name)
        FROM public.checkins c WHERE c.player_id = p_player ORDER BY c.day DESC LIMIT 1)) END,
    'clips', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'goalId', c.goal_id, 'title', c.title, 'url', c.url) ORDER BY c.created_at DESC), '[]'::jsonb)
      FROM public.academy_goal_clips c JOIN public.academy_goals g ON g.id = c.goal_id WHERE c.player_id = p_player AND c.audience = 'family' AND g.status <> 'dropped'));
END;
$$;

-- What a player can take to their next club. It stays open to them after they leave the squad, and holds only what was already shared with them.
CREATE OR REPLACE FUNCTION public.player_passport(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT (public.is_linked_to_player(auth.uid(), p_player) OR public.coaches_academy_player(p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT jsonb_build_object('name', p.name, 'teamName', t.name, 'clubName', c.name,
    'goals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', g.title, 'corner', g.corner, 'status', g.status, 'since', g.created_at::date) ORDER BY g.status = 'achieved' DESC, g.created_at), '[]'::jsonb)
      FROM public.academy_goals g WHERE g.player_id = p.id AND g.status <> 'dropped'),
    'reviews', (SELECT COALESCE(jsonb_agg(jsonb_build_object('on', r.coach_signed_at, 'agreed', r.agreed, 'coach', r.coach_name) ORDER BY r.coach_signed_at DESC), '[]'::jsonb)
      FROM public.academy_reviews r WHERE r.player_id = p.id AND r.coach_signed_at IS NOT NULL),
    'notes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('body', n.body, 'author', n.author_name, 'at', n.created_at) ORDER BY n.created_at DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.academy_notes x WHERE x.player_id = p.id AND x.audience = 'family' ORDER BY x.created_at DESC LIMIT 20) n))
  FROM public.players p LEFT JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.clubs c ON c.id = t.club_id WHERE p.id = p_player);
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. Who may read, write and call what
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  f text;
BEGIN
  FOREACH t IN ARRAY ARRAY['recovery_plans', 'recovery_exercises', 'recovery_days', 'academy_food_guides', 'checkin_agreements', 'checkins', 'academy_goal_clips', 'academy_pathway',
    'academy_aftercare', 'academy_aftercare_calls']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['treats_injury(uuid)', 'log_recovery_day(uuid, date, text, integer, text)', 'writes_food_guides(uuid)', 'approve_food_guide(uuid, timestamptz, text, text)',
    'agree_to_checkins(uuid, boolean)', 'save_checkin(uuid, date, integer, integer, integer, integer, text)', 'academy_checkins(uuid)', 'saw_checkin(uuid)', 'heads_academy_player(uuid)',
    'runs_aftercare(uuid)', 'start_aftercare(uuid, date, text, text, text)', 'academy_family_care(uuid)', 'player_passport(uuid)', 'takes_checkins(uuid)', 'hears_player(uuid, text)']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['concussion_takes_its_time()', 'food_guide_changed()', 'clear_old_care()']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-old-care', '47 3 * * *', 'SELECT public.clear_old_care()');
  END IF;
END;
$$;

CREATE POLICY "recovery_plans_physio" ON public.recovery_plans FOR ALL TO authenticated USING (public.treats_injury(injury_id)) WITH CHECK (public.treats_injury(injury_id));
CREATE POLICY "recovery_exercises_physio" ON public.recovery_exercises FOR ALL TO authenticated USING (public.treats_injury(injury_id)) WITH CHECK (public.treats_injury(injury_id));
CREATE POLICY "recovery_days_physio" ON public.recovery_days FOR SELECT TO authenticated USING (public.treats_injury(injury_id));
CREATE POLICY "academy_food_guides_read" ON public.academy_food_guides FOR SELECT TO authenticated
  USING (public.is_academy_head(academy_id) OR public.is_academy_member(academy_id)
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.academy_id = academy_food_guides.academy_id AND public.coaches_academy_team(s.team_id)));
CREATE POLICY "academy_food_guides_insert" ON public.academy_food_guides FOR INSERT TO authenticated WITH CHECK (public.writes_food_guides(academy_id));
CREATE POLICY "academy_food_guides_update" ON public.academy_food_guides FOR UPDATE TO authenticated USING (public.writes_food_guides(academy_id)) WITH CHECK (public.writes_food_guides(academy_id));
CREATE POLICY "academy_food_guides_delete" ON public.academy_food_guides FOR DELETE TO authenticated USING (public.writes_food_guides(academy_id));
CREATE POLICY "academy_goal_clips_coach" ON public.academy_goal_clips FOR ALL TO authenticated USING (public.coaches_academy_player(player_id)) WITH CHECK (public.coaches_academy_player(player_id));
CREATE POLICY "academy_pathway_head" ON public.academy_pathway FOR ALL TO authenticated USING (public.heads_academy_player(player_id)) WITH CHECK (public.heads_academy_player(player_id));
CREATE POLICY "academy_aftercare_read" ON public.academy_aftercare FOR SELECT TO authenticated USING (public.runs_aftercare(academy_id));
CREATE POLICY "academy_aftercare_update" ON public.academy_aftercare FOR UPDATE TO authenticated USING (public.runs_aftercare(academy_id)) WITH CHECK (public.runs_aftercare(academy_id));
CREATE POLICY "academy_aftercare_delete" ON public.academy_aftercare FOR DELETE TO authenticated USING (public.runs_aftercare(academy_id));
CREATE POLICY "academy_aftercare_calls_staff" ON public.academy_aftercare_calls FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.academy_aftercare a WHERE a.id = aftercare_id)) WITH CHECK (EXISTS (SELECT 1 FROM public.academy_aftercare a WHERE a.id = aftercare_id));

GRANT SELECT, INSERT, UPDATE (summary, aim, next_on, next_time, next_place, contact_name, contact_phone, shared_at, updated_at) ON public.recovery_plans TO authenticated;
GRANT SELECT, INSERT (injury_id, name, how, link), UPDATE (name, how, link, ended_at) ON public.recovery_exercises TO authenticated;
GRANT SELECT ON public.recovery_days TO authenticated;
GRANT SELECT, INSERT (academy_id, moment, title, body), UPDATE (moment, title, body), DELETE ON public.academy_food_guides TO authenticated;
GRANT SELECT, INSERT (goal_id, player_id, title, url, audience), DELETE ON public.academy_goal_clips TO authenticated;
GRANT SELECT, INSERT (player_id, season, plan, next_step, tell_by, told_on), UPDATE (plan, next_step, tell_by, told_on, updated_at) ON public.academy_pathway TO authenticated;
GRANT SELECT, UPDATE (contact_name, contact_details, owner_name, next_place), DELETE ON public.academy_aftercare TO authenticated;
GRANT SELECT, UPDATE (done_on, note, done_by_name) ON public.academy_aftercare_calls TO authenticated;
