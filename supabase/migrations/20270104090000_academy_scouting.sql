-- Academy scouting and recruitment: scouts and their checks, visits, players followed, early years, trials and squad needs.
--
-- What is decided here, not on the screens:
--   * nobody scouts for the academy until their checks are recorded: PVG, references, wellbeing training, code of conduct, talent ID and an ID card in date;
--   * a scout never sees another scout's report, so a second opinion is a second opinion;
--   * parents are contacted only after the child's club has agreed, and never while the child is registered with another academy;
--   * under 9s and younger: a parent agrees before a name is kept, and there are no trials and no judgements;
--   * a trial that ends without a signing ends with feedback the family has been given;
--   * nobody's record is kept for longer than a year unless the family knows about it.
-- The early years stay switched off until the academy records its signed data protection assessment.

-- ---------------------------------------------------------------------------
-- 1. The switch
-- ---------------------------------------------------------------------------
ALTER TABLE public.academies ADD COLUMN IF NOT EXISTS early_years_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled OR recovery_enabled OR checkins_enabled OR ai_drafts_enabled OR practice_enabled OR school_enabled OR mind_enabled OR early_years_enabled)
    OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

-- ---------------------------------------------------------------------------
-- 2. Scouts and their checks
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_scouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  area text CHECK (length(area) <= 200),
  talent_id text NOT NULL DEFAULT 'none' CHECK (talent_id IN ('none', 'working', 'level1', 'level2', 'level3')),
  pvg_on date,
  references_on date,
  wellbeing_on date,
  code_on date,
  card_ends_on date,
  appraisal_on date,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (academy_id, user_id)
);
COMMENT ON COLUMN public.academy_scouts.pvg_on IS 'The day the club confirmed PVG membership. Never what a check said.';

-- For the rules below only: it answers about anybody, so nobody may call it.
CREATE OR REPLACE FUNCTION public.scout_is_cleared(p_academy uuid, p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.academy_scouts s JOIN public.user_academies ua ON ua.academy_id = s.academy_id AND ua.user_id = s.user_id AND ua.role = 'scout'
    WHERE s.academy_id = p_academy AND s.user_id = p_user AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
      AND s.talent_id <> 'none' AND s.pvg_on <= current_date AND s.references_on <= current_date AND s.wellbeing_on <= current_date
      AND s.code_on <= current_date AND s.card_ends_on >= current_date
  );
$$;
CREATE OR REPLACE FUNCTION public.cleared_to_scout(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.scout_is_cleared(p_academy, auth.uid());
$$;

-- Everyone with a scout's role, checked or not. The head sees them all, a scout sees themselves.
CREATE OR REPLACE FUNCTION public.academy_scout_list(p_academy uuid)
RETURNS TABLE (user_id uuid, person_name text, area text, talent_id text, pvg_on date, references_on date, wellbeing_on date, code_on date,
               card_ends_on date, appraisal_on date, cleared boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ua.user_id, COALESCE(NULLIF(btrim(p.name), ''), p.email), s.area, COALESCE(s.talent_id, 'none'), s.pvg_on, s.references_on, s.wellbeing_on, s.code_on,
         s.card_ends_on, s.appraisal_on, public.scout_is_cleared(p_academy, ua.user_id)
  FROM public.user_academies ua JOIN public.profiles p ON p.id = ua.user_id
  LEFT JOIN public.academy_scouts s ON s.academy_id = ua.academy_id AND s.user_id = ua.user_id
  WHERE ua.academy_id = p_academy AND ua.role = 'scout' AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
    AND (public.is_academy_head(p_academy) OR ua.user_id = auth.uid())
  ORDER BY 2;
$$;

CREATE OR REPLACE FUNCTION public.save_academy_scout(p_academy uuid, p_user uuid, p_area text, p_talent_id text, p_pvg date, p_references date,
  p_wellbeing date, p_code date, p_card_ends date, p_appraisal date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Nobody signs off their own checks.
  IF NOT public.is_academy_head(p_academy) OR p_user = auth.uid() THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_academies ua WHERE ua.academy_id = p_academy AND ua.user_id = p_user AND ua.role = 'scout') THEN
    RAISE EXCEPTION 'not_a_scout' USING ERRCODE = '22023';
  END IF;
  IF GREATEST(p_pvg, p_references, p_wellbeing, p_code) > current_date + 1 THEN
    RAISE EXCEPTION 'check_in_future' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.academy_scouts (academy_id, user_id, area, talent_id, pvg_on, references_on, wellbeing_on, code_on, card_ends_on, appraisal_on)
  VALUES (p_academy, p_user, NULLIF(btrim(p_area), ''), p_talent_id, p_pvg, p_references, p_wellbeing, p_code, p_card_ends, p_appraisal)
  ON CONFLICT (academy_id, user_id) DO UPDATE SET area = EXCLUDED.area, talent_id = EXCLUDED.talent_id, pvg_on = EXCLUDED.pvg_on, references_on = EXCLUDED.references_on,
    wellbeing_on = EXCLUDED.wellbeing_on, code_on = EXCLUDED.code_on, card_ends_on = EXCLUDED.card_ends_on, appraisal_on = EXCLUDED.appraisal_on, updated_at = now();
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. What the squads need
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_needs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  age_group text NOT NULL CHECK (age_group ~ '^U1[0-9]$'),
  position text NOT NULL CHECK (length(btrim(position)) BETWEEN 1 AND 80),
  places smallint NOT NULL DEFAULT 1 CHECK (places BETWEEN 1 AND 20),
  why text CHECK (length(why) <= 500),
  by_date date,
  met_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_needs_academy_idx ON public.academy_needs (academy_id);

-- ---------------------------------------------------------------------------
-- 4. Early years: open sessions, counted and never named
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_open_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('open', 'school', 'partner', 'festival', 'mixed_age')),
  on_date date NOT NULL,
  at_time time,
  place text NOT NULL CHECK (length(btrim(place)) BETWEEN 1 AND 200),
  partner text CHECK (length(partner) <= 200),
  youngest smallint NOT NULL CHECK (youngest BETWEEN 4 AND 18),
  oldest smallint NOT NULL CHECK (oldest BETWEEN 4 AND 18),
  came smallint CHECK (came BETWEEN 0 AND 2000),
  born_late smallint,
  note text CHECK (length(note) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_open_sessions_ages CHECK (oldest >= youngest),
  CONSTRAINT academy_open_sessions_counts CHECK (born_late IS NULL OR (came IS NOT NULL AND born_late BETWEEN 0 AND came))
);
COMMENT ON COLUMN public.academy_open_sessions.born_late IS 'How many of those who came were born from July to December.';
CREATE INDEX academy_open_sessions_academy_idx ON public.academy_open_sessions (academy_id, on_date);

-- ---------------------------------------------------------------------------
-- 5. Players followed
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_prospects
  ADD COLUMN registered_with text CHECK (registered_with IN ('grassroots', 'academy', 'school', 'none')),
  ADD COLUMN found_through text CHECK (found_through IN ('match', 'partner', 'open_session', 'family', 'staff', 'other')),
  ADD COLUMN club_asked_on date,
  ADD COLUMN club_agreed_on date,
  ADD COLUMN club_agreed_by text CHECK (length(club_agreed_by) <= 120),
  ADD COLUMN family_told_on date,
  ADD COLUMN look_again_on date,
  ADD COLUMN trial_ends_on date,
  ADD COLUMN trial_contact text CHECK (length(trial_contact) <= 120),
  ADD COLUMN feedback text CHECK (length(feedback) <= 2000),
  ADD COLUMN feedback_given_on date,
  ADD CONSTRAINT academy_prospects_look_again CHECK (look_again_on IS NULL OR stage = 'signed' OR look_again_on <= delete_after);
COMMENT ON COLUMN public.academy_prospects.family_told_on IS 'The day the family was told what the academy keeps about their child and why. UK GDPR allows a month.';

CREATE OR REPLACE FUNCTION public.academy_trial_ready()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_new boolean := TG_OP = 'INSERT';
  v_early boolean := substr(NEW.age_group, 2)::integer <= 9;
BEGIN
  IF NOT v_new AND NEW.academy_id <> OLD.academy_id THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_early THEN
    IF NOT (SELECT a.early_years_enabled FROM public.academies a WHERE a.id = NEW.academy_id) AND (v_new OR NEW.age_group <> OLD.age_group) THEN
      RAISE EXCEPTION 'early_years_off' USING ERRCODE = '23514';
    END IF;
    IF NEW.stage IN ('trial', 'signed') THEN
      RAISE EXCEPTION 'early_no_trial' USING ERRCODE = '23514';
    END IF;
    IF NEW.parents_agreed_on IS NULL THEN
      RAISE EXCEPTION 'early_parent_first' USING ERRCODE = '23514';
    END IF;
  END IF;
  -- Reaching a family, or a trial, waits for the child's own club.
  IF NEW.parents_agreed_on IS NOT NULL OR NEW.stage = 'trial' THEN
    IF NEW.registered_with IS NULL THEN
      RAISE EXCEPTION 'registered_with_needed' USING ERRCODE = '23514';
    ELSIF NEW.registered_with = 'academy' THEN
      RAISE EXCEPTION 'registered_elsewhere' USING ERRCODE = '23514';
    ELSIF NEW.registered_with = 'grassroots' AND (NEW.club_agreed_on IS NULL OR btrim(COALESCE(NEW.club_agreed_by, '')) = '') THEN
      RAISE EXCEPTION 'club_agreement_first' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.stage = 'trial' THEN
    IF NEW.registration_checked_on IS NULL OR NEW.parents_agreed_on IS NULL OR NEW.medical_received_on IS NULL OR NEW.decision_explained_on IS NULL THEN
      RAISE EXCEPTION 'trial_checks_missing' USING ERRCODE = '23514';
    END IF;
    IF NEW.trial_ends_on IS NULL OR btrim(COALESCE(NEW.trial_contact, '')) = '' THEN
      RAISE EXCEPTION 'trial_plan_missing' USING ERRCODE = '23514';
    END IF;
    -- A second trial needs feedback of its own.
    IF v_new OR OLD.stage <> 'trial' THEN
      NEW.feedback := NULL;
      NEW.feedback_given_on := NULL;
    END IF;
  ELSIF NOT v_new AND OLD.stage = 'trial' AND NEW.stage <> 'signed'
    AND (btrim(COALESCE(NEW.feedback, '')) = '' OR NEW.feedback_given_on IS NULL) THEN
    RAISE EXCEPTION 'feedback_first' USING ERRCODE = '23514';
  END IF;
  -- Nobody is on file for more than a year without their family knowing.
  IF NEW.family_told_on IS NULL AND NEW.stage <> 'signed'
    AND NEW.delete_after > (CASE WHEN v_new THEN current_date ELSE OLD.created_at::date END + interval '12 months')::date + 1 THEN
    RAISE EXCEPTION 'tell_family_first' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Visits
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_scout_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  scout_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scout_name text NOT NULL DEFAULT '',
  kind text NOT NULL CHECK (kind IN ('academy_match', 'academy_training', 'club_match', 'club_training', 'school')),
  -- One moment, so that 72 hours before it is the same everywhere.
  starts_at timestamptz NOT NULL,
  host text NOT NULL CHECK (length(btrim(host)) BETWEEN 1 AND 160),
  opponent text CHECK (length(opponent) <= 160),
  place text CHECK (length(place) <= 200),
  age_group text CHECK (age_group ~ '^U[0-9]{1,2}$'),
  host_told_at timestamptz,
  host_agreed_on date,
  done_at timestamptz,
  summary text CHECK (length(summary) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_scout_visits_academy_idx ON public.academy_scout_visits (academy_id, starts_at);
CREATE INDEX academy_scout_visits_scout_idx ON public.academy_scout_visits (scout_id);
CREATE TABLE public.academy_visit_players (
  visit_id uuid NOT NULL REFERENCES public.academy_scout_visits(id) ON DELETE CASCADE,
  prospect_id uuid NOT NULL REFERENCES public.academy_prospects(id) ON DELETE CASCADE,
  PRIMARY KEY (visit_id, prospect_id)
);
CREATE INDEX academy_visit_players_prospect_idx ON public.academy_visit_players (prospect_id);

-- Plans a visit. A head sends any cleared scout or goes themselves; a cleared scout plans their own and names only players they already follow.
CREATE OR REPLACE FUNCTION public.plan_scout_visit(p_academy uuid, p_scout uuid, p_kind text, p_starts timestamptz, p_host text, p_opponent text, p_place text,
  p_age text, p_players uuid[] DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_head boolean := public.is_academy_head(p_academy);
  v_id uuid;
BEGIN
  IF NOT v_head AND NOT (p_scout = auth.uid() AND public.is_academy_member(p_academy, ARRAY['scout'])) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT public.scout_is_cleared(p_academy, p_scout) AND NOT EXISTS (
    SELECT 1 FROM public.user_academies ua WHERE ua.academy_id = p_academy AND ua.user_id = p_scout AND ua.role IN ('head_of_academy', 'academy_admin')
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)) THEN
    RAISE EXCEPTION 'scout_not_cleared' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_players) x WHERE NOT EXISTS (
    SELECT 1 FROM public.academy_prospects p WHERE p.id = x AND p.academy_id = p_academy AND (v_head OR public.scouted_by_me(p.id)))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_scout_visits (academy_id, scout_id, scout_name, kind, starts_at, host, opponent, place, age_group)
  SELECT p_academy, p.id, COALESCE(NULLIF(btrim(p.name), ''), p.email, 'Scout'), p_kind, p_starts, btrim(p_host), NULLIF(btrim(p_opponent), ''), NULLIF(btrim(p_place), ''), NULLIF(p_age, '')
  FROM public.profiles p WHERE p.id = p_scout RETURNING id INTO v_id;
  INSERT INTO public.academy_visit_players (visit_id, prospect_id) SELECT DISTINCT v_id, x FROM unnest(p_players) x;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_scout_visit(p_visit uuid, p_summary text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.academy_scout_visits v SET done_at = COALESCE(v.done_at, now()), summary = NULLIF(btrim(p_summary), '')
  WHERE v.id = p_visit AND (public.is_academy_head(v.academy_id) OR (v.scout_id = auth.uid() AND public.is_academy_member(v.academy_id, ARRAY['scout'])));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- As before, and a scout sent to watch a player can open them. Other scouts' reports stay closed to them.
CREATE OR REPLACE FUNCTION public.scouted_by_me(p_prospect uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.academy_prospects p WHERE p.id = p_prospect AND public.is_academy_member(p.academy_id, ARRAY['scout'])
      AND (p.created_by = auth.uid()
        OR EXISTS (SELECT 1 FROM public.academy_scout_reports r WHERE r.prospect_id = p.id AND r.author_id = auth.uid())
        OR EXISTS (SELECT 1 FROM public.academy_visit_players vp JOIN public.academy_scout_visits v ON v.id = vp.visit_id WHERE vp.prospect_id = p.id AND v.scout_id = auth.uid()))
  );
$$;

-- ---------------------------------------------------------------------------
-- 7. Reports: what was seen, before what is advised
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_scout_reports
  ADD COLUMN seen_how text NOT NULL DEFAULT 'match' CHECK (seen_how IN ('match', 'training', 'video')),
  ADD COLUMN minutes_watched smallint CHECK (minutes_watched BETWEEN 1 AND 200),
  ADD COLUMN played_as text CHECK (length(played_as) <= 80),
  ADD COLUMN size_beside text CHECK (size_beside IN ('smaller', 'similar', 'bigger')),
  ADD COLUMN on_ball text CHECK (on_ball IN ('rarely', 'sometimes', 'often')),
  ADD COLUMN decisions text CHECK (decisions IN ('rarely', 'sometimes', 'often')),
  ADD COLUMN movement text CHECK (movement IN ('rarely', 'sometimes', 'often')),
  ADD COLUMN response text CHECK (response IN ('rarely', 'sometimes', 'often')),
  ADD COLUMN with_others text CHECK (with_others IN ('rarely', 'sometimes', 'often'));

CREATE OR REPLACE FUNCTION public.academy_report_fits_age()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (SELECT substr(p.age_group, 2)::integer <= 9 FROM public.academy_prospects p WHERE p.id = NEW.prospect_id)
    AND (NEW.advice = 'trial' OR NEW.size_beside IS NOT NULL OR COALESCE(NEW.on_ball, NEW.decisions, NEW.movement, NEW.response, NEW.with_others) IS NOT NULL) THEN
    RAISE EXCEPTION 'early_no_judging' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_report_fits_age BEFORE INSERT ON public.academy_scout_reports FOR EACH ROW EXECUTE FUNCTION public.academy_report_fits_age();

-- ---------------------------------------------------------------------------
-- 8. Trials: training counts as well, and only matches run out
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_trial_matches
  ADD COLUMN kind text NOT NULL DEFAULT 'match' CHECK (kind IN ('match', 'training')),
  ADD COLUMN note text CHECK (length(note) <= 1000);

CREATE OR REPLACE FUNCTION public.academy_trial_match_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_age text;
  v_stage text;
  v_limit integer;
BEGIN
  -- Locked, so two people adding the last match at once cannot both succeed.
  SELECT p.age_group, p.stage, a.trial_match_limit INTO v_age, v_stage, v_limit
  FROM public.academy_prospects p JOIN public.academies a ON a.id = p.academy_id WHERE p.id = NEW.prospect_id FOR UPDATE OF p;
  IF v_stage IS DISTINCT FROM 'trial' THEN
    RAISE EXCEPTION 'not_on_trial' USING ERRCODE = '23514';
  END IF;
  IF NEW.kind = 'match' AND v_age <> 'U11'
    AND (SELECT COUNT(*) FROM public.academy_trial_matches m WHERE m.prospect_id = NEW.prospect_id AND m.kind = 'match') >= v_limit THEN
    RAISE EXCEPTION 'trial_limit' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. Who sees and changes what
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_scouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_needs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_open_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_scout_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_visit_players ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.academy_scouts, public.academy_needs, public.academy_open_sessions, public.academy_scout_visits, public.academy_visit_players FROM PUBLIC, anon, authenticated;
-- academy_scouts is read and written only through its functions.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_needs, public.academy_open_sessions TO authenticated;
GRANT SELECT, DELETE, UPDATE (host_told_at, host_agreed_on) ON public.academy_scout_visits TO authenticated;
GRANT SELECT ON public.academy_visit_players TO authenticated;
GRANT INSERT (seen_how, minutes_watched, played_as, size_beside, on_ball, decisions, movement, response, with_others) ON public.academy_scout_reports TO authenticated;
GRANT ALL ON public.academy_scouts, public.academy_needs, public.academy_open_sessions, public.academy_scout_visits, public.academy_visit_players TO service_role;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['cleared_to_scout(uuid)', 'academy_scout_list(uuid)', 'save_academy_scout(uuid, uuid, text, text, date, date, date, date, date, date)',
    'plan_scout_visit(uuid, uuid, text, timestamptz, text, text, text, text, uuid[])', 'finish_scout_visit(uuid, text)', 'scouted_by_me(uuid)']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['scout_is_cleared(uuid, uuid)', 'academy_report_fits_age()', 'academy_trial_ready()', 'academy_trial_match_limit()']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END;
$$;

CREATE POLICY "academy_needs_read" ON public.academy_needs FOR SELECT TO authenticated USING (public.is_academy_head(academy_id) OR public.is_academy_member(academy_id, ARRAY['scout']));
CREATE POLICY "academy_needs_insert" ON public.academy_needs FOR INSERT TO authenticated WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_needs_update" ON public.academy_needs FOR UPDATE TO authenticated USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_needs_delete" ON public.academy_needs FOR DELETE TO authenticated USING (public.is_academy_head(academy_id));
CREATE POLICY "academy_open_sessions_read" ON public.academy_open_sessions FOR SELECT TO authenticated USING (public.is_academy_head(academy_id) OR public.is_academy_member(academy_id, ARRAY['scout']));
CREATE POLICY "academy_open_sessions_insert" ON public.academy_open_sessions FOR INSERT TO authenticated WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_open_sessions_update" ON public.academy_open_sessions FOR UPDATE TO authenticated USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_open_sessions_delete" ON public.academy_open_sessions FOR DELETE TO authenticated USING (public.is_academy_head(academy_id));
CREATE POLICY "academy_scout_visits_read" ON public.academy_scout_visits FOR SELECT TO authenticated
  USING (public.is_academy_head(academy_id) OR (scout_id = (SELECT auth.uid()) AND public.is_academy_member(academy_id, ARRAY['scout'])));
CREATE POLICY "academy_scout_visits_update" ON public.academy_scout_visits FOR UPDATE TO authenticated USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_scout_visits_delete" ON public.academy_scout_visits FOR DELETE TO authenticated USING (public.is_academy_head(academy_id));
CREATE POLICY "academy_visit_players_read" ON public.academy_visit_players FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.academy_scout_visits v WHERE v.id = visit_id));

-- A scout adds players and reports only with every check in date.
DROP POLICY "academy_prospects_insert" ON public.academy_prospects;
CREATE POLICY "academy_prospects_insert" ON public.academy_prospects FOR INSERT TO authenticated
  WITH CHECK (public.is_academy_head(academy_id) OR (stage IN ('seen', 'watching') AND created_by = (SELECT auth.uid()) AND public.cleared_to_scout(academy_id)));
DROP POLICY "academy_scout_reports_insert" ON public.academy_scout_reports;
CREATE POLICY "academy_scout_reports_insert" ON public.academy_scout_reports FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()) AND (public.runs_prospect(prospect_id) OR (public.scouted_by_me(prospect_id)
    AND EXISTS (SELECT 1 FROM public.academy_prospects p WHERE p.id = prospect_id AND public.cleared_to_scout(p.academy_id)))));
