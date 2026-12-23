-- The academy, rebuilt around one development record for each player.
--
-- Who sees what is decided here, not on the screens:
--   * staff reach players through the academy's squads, and a role can be limited to some squads and to a last day;
--   * families never read these tables: academy_family_plan() hands them only what was shared;
--   * injuries in academy squads are for the physio, and coaches see only what to change in training;
--   * a wellbeing concern can be opened only by the academy's wellbeing officers, and every opening is recorded.
-- Growth and concerns stay switched off until the academy records its signed data protection assessment.

-- ---------------------------------------------------------------------------
-- 1. Close the first version's tables, wherever they were ever created
-- ---------------------------------------------------------------------------
-- Their rules let anyone read children's records. Where a table exists its rules go, which leaves it closed; no row is deleted.
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'prospect','scout_report','trial_session','scouting_settings','welfare_log','school_attendance','safeguarding_checklist',
    'education_plan','parent_message','audit_log','coaching_qualification','cpd_record','curriculum_outcome','session_plan',
    'session_plan_outcome','dual_registration','squad_promotion']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
      END LOOP;
    END IF;
  END LOOP;
END;
$$;

-- What the next step removes is kept here first, so it can be put back. Nobody but the database owner can read it;
-- drop the table once the change has settled.
CREATE TABLE IF NOT EXISTS public.academy_rebuild_old_summaries (
  player_id uuid PRIMARY KEY,
  performance_summary jsonb NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.academy_rebuild_old_summaries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.academy_rebuild_old_summaries FROM PUBLIC, anon, authenticated;
INSERT INTO public.academy_rebuild_old_summaries (player_id, performance_summary)
SELECT id, performance_summary FROM public.players
WHERE performance_summary ?| ARRAY['overall_rating', 'maturation_badge', 'acwr']
ON CONFLICT DO NOTHING;

-- The rating was worked out from training load and injury, and the maturity label was the wrong way round.
UPDATE public.players
SET performance_summary = performance_summary - 'overall_rating' - 'maturation_badge' - 'acwr'
WHERE performance_summary ?| ARRAY['overall_rating', 'maturation_badge', 'acwr'];

-- ---------------------------------------------------------------------------
-- 2. The academy: framework, squads, and roles with a scope
-- ---------------------------------------------------------------------------
ALTER TABLE public.academies
  ADD COLUMN IF NOT EXISTS framework text NOT NULL DEFAULT 'cas' CHECK (framework IN ('cas', 'eppp')),
  ADD COLUMN IF NOT EXISTS level text CHECK (level IN ('elite', 'performance_progressive', 'performance', 'advanced_youth')),
  ADD COLUMN IF NOT EXISTS standards_season text NOT NULL DEFAULT '2025/26',
  ADD COLUMN IF NOT EXISTS trial_match_limit integer NOT NULL DEFAULT 5 CHECK (trial_match_limit BETWEEN 1 AND 50),
  ADD COLUMN IF NOT EXISTS dpia_signed_on date,
  ADD COLUMN IF NOT EXISTS dpia_signed_by text,
  ADD COLUMN IF NOT EXISTS growth_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS concerns_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled) OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

ALTER TABLE public.user_academies
  ADD COLUMN IF NOT EXISTS team_ids uuid[],
  ADD COLUMN IF NOT EXISTS ends_on date;
COMMENT ON COLUMN public.user_academies.team_ids IS 'The squads this role covers. Null covers every squad.';

CREATE TABLE IF NOT EXISTS public.academy_squads (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS academy_squads_academy_idx ON public.academy_squads (academy_id);

-- A role that has ended no longer counts anywhere this is asked.
CREATE OR REPLACE FUNCTION public.is_academy_member(_academy_id uuid, _roles text[] DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_academies ua
    WHERE ua.user_id = auth.uid() AND ua.academy_id = _academy_id
      AND (_roles IS NULL OR ua.role = ANY (_roles))
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
  );
$$;

-- The caller holds one of these roles for this squad.
CREATE OR REPLACE FUNCTION public.has_academy_role(p_academy uuid, p_team uuid, p_roles text[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_academies ua
    WHERE ua.user_id = auth.uid() AND ua.academy_id = p_academy AND ua.role = ANY (p_roles)
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
      AND (ua.team_ids IS NULL OR p_team = ANY (ua.team_ids))
  );
$$;

CREATE OR REPLACE FUNCTION public.is_academy_head(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_global_admin(auth.uid()) OR public.is_academy_member(p_academy, ARRAY['head_of_academy', 'academy_admin']);
$$;

-- Deliberately without global admins: running the platform is no reason to read a child's concern.
CREATE OR REPLACE FUNCTION public.is_wellbeing_officer(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_academy_member(p_academy, ARRAY['academy_welfare_officer', 'welfare_officer']);
$$;

CREATE OR REPLACE FUNCTION public.is_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = p_player);
$$;

-- Coaches a squad, through an academy role or as the team's own manager or coach.
CREATE OR REPLACE FUNCTION public.coaches_academy_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.academy_squads s
    WHERE s.team_id = p_team AND (
      public.is_global_admin(auth.uid())
      OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_admin', 'academy_coach', 'academy_staff', 'analyst'])
      OR EXISTS (
        SELECT 1 FROM public.user_teams ut
        WHERE ut.team_id = s.team_id AND ut.user_id = auth.uid()
          AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.coaches_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.coaches_academy_team(p.team_id));
$$;

CREATE OR REPLACE FUNCTION public.treats_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id
    WHERE p.id = p_player AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio'])
  );
$$;

CREATE OR REPLACE FUNCTION public.safeguards_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id
    WHERE p.id = p_player AND public.is_wellbeing_officer(s.academy_id)
  );
$$;

-- Records growth: the physio, the head of academy and the analyst, once the assessment is signed.
CREATE OR REPLACE FUNCTION public.measures_academy_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.players p
    JOIN public.academy_squads s ON s.team_id = p.team_id
    JOIN public.academies a ON a.id = s.academy_id
    WHERE p.id = p_player AND a.growth_enabled
      AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio', 'head_of_academy', 'academy_admin', 'analyst'])
  );
$$;

CREATE OR REPLACE FUNCTION public.my_name()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(NULLIF(btrim(p.name), ''), 'Staff') FROM public.profiles p WHERE p.id = auth.uid();
$$;

-- Every role sees its own academy; before this, coaches, physios, scouts and officers could not.
DROP POLICY IF EXISTS "Academy members or club members can view academies" ON public.academies;
CREATE POLICY "Academy members or club members can view academies" ON public.academies FOR SELECT TO authenticated
USING (
  public.is_global_admin((SELECT auth.uid()))
  OR public.is_academy_member(id)
  OR EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = academies.club_id AND uc.user_id = (SELECT auth.uid()))
  OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.academy_id = academies.id AND public.coaches_academy_team(s.team_id))
);

ALTER TABLE public.academy_squads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "academy_squads_select" ON public.academy_squads FOR SELECT TO authenticated
  USING (public.is_academy_head(academy_id) OR public.is_academy_member(academy_id) OR public.coaches_academy_team(team_id));
CREATE POLICY "academy_squads_insert" ON public.academy_squads FOR INSERT TO authenticated WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_squads_delete" ON public.academy_squads FOR DELETE TO authenticated USING (public.is_academy_head(academy_id));

-- An academy takes squads from its own club only; otherwise its staff could reach another club's children.
CREATE OR REPLACE FUNCTION public.academy_squad_from_own_club()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.academies a
    WHERE a.id = NEW.academy_id AND (
      EXISTS (SELECT 1 FROM public.club_teams ct WHERE ct.club_id = a.club_id AND ct.team_id = NEW.team_id)
      OR EXISTS (SELECT 1 FROM public.teams t WHERE t.id = NEW.team_id AND t.club_id = a.club_id))
  ) THEN
    RAISE EXCEPTION 'squad_not_in_club' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_squad_from_own_club BEFORE INSERT OR UPDATE ON public.academy_squads
  FOR EACH ROW EXECUTE FUNCTION public.academy_squad_from_own_club();

-- Concerns need someone to receive them.
CREATE OR REPLACE FUNCTION public.academy_concerns_need_officer()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.concerns_enabled AND NOT EXISTS (
    SELECT 1 FROM public.user_academies ua
    WHERE ua.academy_id = NEW.id AND ua.role IN ('academy_welfare_officer', 'welfare_officer')
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
  ) THEN
    RAISE EXCEPTION 'no_officer' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_concerns_need_officer BEFORE INSERT OR UPDATE OF concerns_enabled ON public.academies
  FOR EACH ROW EXECUTE FUNCTION public.academy_concerns_need_officer();

-- Starts a club's academy with the signed-in club admin as its administrator, in one step.
CREATE OR REPLACE FUNCTION public.create_academy(p_club uuid, p_name text, p_level text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_user IS NULL OR NOT (
    public.is_global_admin(v_user)
    OR EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = p_club AND uc.user_id = v_user AND uc.role IN ('club_admin', 'club_chair'))
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF btrim(COALESCE(p_name, '')) = '' THEN
    RAISE EXCEPTION 'name_needed' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.academies a WHERE a.club_id = p_club) THEN
    RAISE EXCEPTION 'already_has_academy' USING ERRCODE = '23505';
  END IF;
  INSERT INTO public.academies (name, club_id, level) VALUES (btrim(p_name), p_club, p_level) RETURNING id INTO v_id;
  INSERT INTO public.user_academies (user_id, academy_id, role) VALUES (v_user, v_id, 'academy_admin');
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.add_academy_person(p_academy uuid, p_email text, p_role text, p_team_ids uuid[] DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid;
BEGIN
  IF NOT public.is_academy_head(p_academy) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT p.id INTO v_user FROM public.profiles p WHERE lower(p.email) = lower(btrim(p_email)) LIMIT 1;
  IF v_user IS NULL THEN
    RETURN 'no_account';
  END IF;
  INSERT INTO public.user_academies (user_id, academy_id, role, team_ids)
  VALUES (v_user, p_academy, p_role, CASE WHEN cardinality(p_team_ids) > 0 THEN p_team_ids END)
  ON CONFLICT (user_id, academy_id, role) DO UPDATE SET team_ids = EXCLUDED.team_ids, ends_on = NULL;
  RETURN 'added';
END;
$$;

CREATE OR REPLACE FUNCTION public.get_academy_people(p_academy uuid)
RETURNS TABLE (membership_id uuid, person_name text, person_email text, role text, team_ids uuid[], ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ua.id, COALESCE(NULLIF(btrim(p.name), ''), p.email), p.email, ua.role, ua.team_ids, ua.ends_on
  FROM public.user_academies ua JOIN public.profiles p ON p.id = ua.user_id
  WHERE ua.academy_id = p_academy AND public.is_academy_head(p_academy)
  ORDER BY 2, 4;
$$;

-- ---------------------------------------------------------------------------
-- 3. The development record: goals, notes, reviews
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  corner text NOT NULL CHECK (corner IN ('technical', 'tactical', 'physical', 'psychological', 'social')),
  status text NOT NULL DEFAULT 'started' CHECK (status IN ('started', 'improving', 'on_track', 'achieved', 'dropped')),
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, player_id)
);
CREATE INDEX academy_goals_player_idx ON public.academy_goals (player_id);

CREATE TABLE public.academy_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  goal_id uuid,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  audience text NOT NULL CHECK (audience IN ('family', 'staff', 'medical')),
  author_id uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (goal_id, player_id) REFERENCES public.academy_goals (id, player_id)
);
COMMENT ON COLUMN public.academy_notes.audience IS 'family: staff, player and family. staff: staff only. medical: the physio only.';
CREATE INDEX academy_notes_player_idx ON public.academy_notes (player_id, created_at DESC);

CREATE TABLE public.academy_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  due_on date NOT NULL,
  meeting_time time,
  place text,
  with_parent boolean NOT NULL DEFAULT true,
  agreed text CHECK (length(agreed) <= 4000),
  parent_coming_at timestamptz,
  coach_signed_at timestamptz,
  coach_signed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  coach_name text,
  parent_signed_at timestamptz,
  parent_signed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  parent_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_reviews_player_idx ON public.academy_reviews (player_id, due_on);
-- A player has one review being prepared at a time.
CREATE UNIQUE INDEX academy_reviews_one_open ON public.academy_reviews (player_id) WHERE coach_signed_at IS NULL;

CREATE TABLE public.academy_review_voices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.academy_reviews(id) ON DELETE CASCADE,
  voice text NOT NULL CHECK (voice IN ('player', 'parent', 'coach', 'physio', 'staff')),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, author_id, voice)
);

CREATE TABLE public.academy_training_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  what text NOT NULL CHECK (length(btrim(what)) BETWEEN 1 AND 300),
  starts_on date NOT NULL DEFAULT current_date,
  ends_on date NOT NULL,
  ended_at timestamptz,
  set_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  set_by_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);
COMMENT ON COLUMN public.academy_training_changes.what IS 'What to do differently in training. Coaches and the family read it, so it never names an injury.';
CREATE INDEX academy_training_changes_player_idx ON public.academy_training_changes (player_id, ends_on);

ALTER TABLE public.academy_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_review_voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_training_changes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "academy_goals_select" ON public.academy_goals FOR SELECT TO authenticated
  USING (public.coaches_academy_player(player_id) OR (corner = 'physical' AND public.treats_academy_player(player_id)));
CREATE POLICY "academy_goals_insert" ON public.academy_goals FOR INSERT TO authenticated
  WITH CHECK (public.coaches_academy_player(player_id) OR (corner = 'physical' AND public.treats_academy_player(player_id)));
CREATE POLICY "academy_goals_update" ON public.academy_goals FOR UPDATE TO authenticated
  USING (public.coaches_academy_player(player_id) OR (corner = 'physical' AND public.treats_academy_player(player_id)))
  WITH CHECK (public.coaches_academy_player(player_id) OR (corner = 'physical' AND public.treats_academy_player(player_id)));

CREATE POLICY "academy_notes_select" ON public.academy_notes FOR SELECT TO authenticated
  USING (
    CASE audience
      WHEN 'medical' THEN public.treats_academy_player(player_id)
      ELSE public.coaches_academy_player(player_id)
        OR (public.treats_academy_player(player_id) AND (author_id = (SELECT auth.uid()) OR EXISTS (
             SELECT 1 FROM public.academy_goals g WHERE g.id = goal_id AND g.corner = 'physical')))
        OR (audience = 'family' AND public.safeguards_player(player_id))
    END
  );
CREATE POLICY "academy_notes_insert" ON public.academy_notes FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND (public.treats_academy_player(player_id) OR (audience <> 'medical' AND public.coaches_academy_player(player_id)))
  );

CREATE POLICY "academy_reviews_select" ON public.academy_reviews FOR SELECT TO authenticated
  USING (public.coaches_academy_player(player_id) OR public.treats_academy_player(player_id));
CREATE POLICY "academy_reviews_insert" ON public.academy_reviews FOR INSERT TO authenticated
  WITH CHECK (public.coaches_academy_player(player_id));
-- Once the coach has signed, what was agreed stands.
CREATE POLICY "academy_reviews_update" ON public.academy_reviews FOR UPDATE TO authenticated
  USING (coach_signed_at IS NULL AND public.coaches_academy_player(player_id))
  WITH CHECK (coach_signed_at IS NULL AND public.coaches_academy_player(player_id));

CREATE POLICY "academy_review_voices_select" ON public.academy_review_voices FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.academy_reviews r WHERE r.id = review_id
    AND (public.coaches_academy_player(r.player_id) OR public.treats_academy_player(r.player_id))));

CREATE POLICY "academy_training_changes_select" ON public.academy_training_changes FOR SELECT TO authenticated
  USING (public.coaches_academy_player(player_id) OR public.treats_academy_player(player_id));
CREATE POLICY "academy_training_changes_insert" ON public.academy_training_changes FOR INSERT TO authenticated
  WITH CHECK (public.coaches_academy_player(player_id) OR public.treats_academy_player(player_id));
CREATE POLICY "academy_training_changes_update" ON public.academy_training_changes FOR UPDATE TO authenticated
  USING (public.treats_academy_player(player_id) OR set_by = (SELECT auth.uid()))
  WITH CHECK (public.treats_academy_player(player_id) OR set_by = (SELECT auth.uid()));

-- The academy's players, with nothing medical and no family codes. Only the caller's own squads come back.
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
      OR public.has_academy_role(s.academy_id, t.id, ARRAY['physio', 'academy_welfare_officer', 'welfare_officer']))
  ORDER BY t.name, p.name;
$$;

-- What someone wants said in a review. Their place decides whose voice it is. Works for staff and for the family.
CREATE OR REPLACE FUNCTION public.save_review_voice(p_review uuid, p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_player uuid;
  v_voice text;
BEGIN
  SELECT r.player_id INTO v_player FROM public.academy_reviews r WHERE r.id = p_review AND r.coach_signed_at IS NULL;
  IF v_player IS NULL THEN
    RAISE EXCEPTION 'review_closed' USING ERRCODE = '22023';
  END IF;
  SELECT CASE WHEN up.relationship = 'self' THEN 'player' ELSE 'parent' END INTO v_voice
  FROM public.user_players up WHERE up.user_id = v_user AND up.player_id = v_player AND public.is_academy_player(v_player) LIMIT 1;
  IF v_voice IS NULL THEN
    v_voice := CASE WHEN public.treats_academy_player(v_player) THEN 'physio'
                    WHEN public.coaches_academy_player(v_player) THEN 'coach' END;
  END IF;
  IF v_voice IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_review_voices (review_id, voice, body, author_id, author_name)
  VALUES (p_review, v_voice, btrim(p_body), v_user, public.my_name())
  ON CONFLICT (review_id, author_id, voice) DO UPDATE SET body = EXCLUDED.body, updated_at = now();
END;
$$;

-- The coach signs, which shares what was agreed with the family, and can set the next review in the same step.
CREATE OR REPLACE FUNCTION public.sign_review_as_coach(p_review uuid, p_next_due date DEFAULT NULL, p_next_with_parent boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_review public.academy_reviews%ROWTYPE;
BEGIN
  SELECT * INTO v_review FROM public.academy_reviews r WHERE r.id = p_review FOR UPDATE;
  IF v_review.id IS NULL OR NOT public.coaches_academy_player(v_review.player_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_review.coach_signed_at IS NOT NULL THEN
    RAISE EXCEPTION 'already_signed' USING ERRCODE = '22023';
  END IF;
  IF btrim(COALESCE(v_review.agreed, '')) = '' THEN
    RAISE EXCEPTION 'agreed_needed' USING ERRCODE = '22023';
  END IF;
  UPDATE public.academy_reviews SET coach_signed_at = now(), coach_signed_by = auth.uid(), coach_name = public.my_name() WHERE id = p_review;
  IF p_next_due IS NOT NULL THEN
    INSERT INTO public.academy_reviews (player_id, due_on, with_parent) VALUES (v_review.player_id, p_next_due, p_next_with_parent);
  END IF;
END;
$$;

-- A parent or guardian, never the player's own account, signs what the coach has signed.
CREATE OR REPLACE FUNCTION public.sign_review_as_parent(p_review uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.academy_reviews r
  SET parent_signed_at = now(), parent_signed_by = auth.uid(), parent_name = public.my_name()
  WHERE r.id = p_review AND r.coach_signed_at IS NOT NULL AND r.parent_signed_at IS NULL
    AND EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = auth.uid() AND up.player_id = r.player_id AND up.relationship <> 'self');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.answer_review_invite(p_review uuid, p_coming boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.academy_reviews r SET parent_coming_at = CASE WHEN p_coming THEN now() END
  WHERE r.id = p_review AND r.coach_signed_at IS NULL AND r.with_parent
    AND EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = auth.uid() AND up.player_id = r.player_id AND up.relationship <> 'self');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Growth, playing down, injuries and load
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_growth (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  measured_on date NOT NULL CHECK (measured_on <= current_date + 1),
  height_cm numeric(4,1) NOT NULL CHECK (height_cm BETWEEN 80 AND 230),
  weight_kg numeric(4,1) CHECK (weight_kg BETWEEN 15 AND 150),
  predicted_adult_cm numeric(4,1) CHECK (predicted_adult_cm BETWEEN 120 AND 230),
  joint_pain boolean NOT NULL DEFAULT false,
  recorded_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, measured_on)
);
COMMENT ON COLUMN public.academy_growth.predicted_adult_cm IS 'From the academy''s Scottish FA growth screening (Khamis-Roche). The app does not work it out.';

CREATE TABLE public.academy_play_down (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'declined')),
  submitted_on date NOT NULL DEFAULT current_date,
  approved_on date,
  -- An approval lasts three months.
  expires_on date GENERATED ALWAYS AS ((approved_on + interval '3 months')::date) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'approved') = (approved_on IS NOT NULL))
);
CREATE INDEX academy_play_down_player_idx ON public.academy_play_down (player_id);

ALTER TABLE public.academy_growth ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_play_down ENABLE ROW LEVEL SECURITY;
CREATE POLICY "academy_growth_select" ON public.academy_growth FOR SELECT TO authenticated USING (public.measures_academy_player(player_id));
CREATE POLICY "academy_growth_insert" ON public.academy_growth FOR INSERT TO authenticated WITH CHECK (public.measures_academy_player(player_id));
CREATE POLICY "academy_growth_update" ON public.academy_growth FOR UPDATE TO authenticated
  USING (public.measures_academy_player(player_id)) WITH CHECK (public.measures_academy_player(player_id));
CREATE POLICY "academy_growth_delete" ON public.academy_growth FOR DELETE TO authenticated USING (public.measures_academy_player(player_id));
CREATE POLICY "academy_play_down_select" ON public.academy_play_down FOR SELECT TO authenticated
  USING (public.coaches_academy_player(player_id) OR public.measures_academy_player(player_id));
CREATE POLICY "academy_play_down_insert" ON public.academy_play_down FOR INSERT TO authenticated WITH CHECK (public.measures_academy_player(player_id));
CREATE POLICY "academy_play_down_update" ON public.academy_play_down FOR UPDATE TO authenticated
  USING (public.measures_academy_player(player_id)) WITH CHECK (public.measures_academy_player(player_id));

-- Measurements for the screen. Joint pain is a health detail: only those who measure see it.
CREATE OR REPLACE FUNCTION public.academy_growth_list(p_academy uuid)
RETURNS TABLE (player_id uuid, measured_on date, height_cm numeric, predicted_adult_cm numeric, joint_pain boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT g.player_id, g.measured_on, g.height_cm, g.predicted_adult_cm,
         CASE WHEN public.measures_academy_player(g.player_id) THEN g.joint_pain END
  FROM public.academy_growth g
  JOIN public.players p ON p.id = g.player_id
  JOIN public.academy_squads s ON s.team_id = p.team_id
  JOIN public.academies a ON a.id = s.academy_id
  WHERE s.academy_id = p_academy AND a.growth_enabled AND g.measured_on >= current_date - 550
    AND (public.coaches_academy_team(s.team_id) OR public.measures_academy_player(g.player_id))
  ORDER BY g.player_id, g.measured_on;
$$;

-- Each player's training load this week beside their own average week over the four before it.
CREATE OR REPLACE FUNCTION public.academy_load(p_academy uuid)
RETURNS TABLE (player_id uuid, this_week numeric, usual_week numeric, weeks_logged integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id,
         COALESCE(SUM(l.load_au) FILTER (WHERE l.session_date > current_date - 7), 0),
         ROUND(COALESCE(SUM(l.load_au) FILTER (WHERE l.session_date <= current_date - 7), 0) / 4, 0),
         (COUNT(DISTINCT (current_date - l.session_date) / 7) FILTER (WHERE l.session_date <= current_date - 7))::integer
  FROM public.academy_squads s
  JOIN public.players p ON p.team_id = s.team_id
  JOIN public.training_load l ON l.player_id = p.id AND l.session_date > current_date - 35 AND l.session_date <= current_date
  WHERE s.academy_id = p_academy AND (public.coaches_academy_team(s.team_id) OR public.treats_academy_player(p.id))
  GROUP BY p.id;
$$;

-- Injuries: in academy squads the physio's, elsewhere as before.
DROP POLICY IF EXISTS "injury_record_select" ON public.injury_record;
DROP POLICY IF EXISTS "injury_record_insert" ON public.injury_record;
DROP POLICY IF EXISTS "injury_record_update" ON public.injury_record;
DROP POLICY IF EXISTS "injury_record_delete" ON public.injury_record;
CREATE POLICY "injury_record_select" ON public.injury_record FOR SELECT TO authenticated
  USING (
    public.is_linked_to_player((SELECT auth.uid()), player_id)
    OR public.treats_academy_player(player_id)
    OR (NOT public.is_academy_player(player_id)
      AND (public.is_global_admin((SELECT auth.uid())) OR public.is_player_team_staff(player_id) OR public.is_player_club_admin(player_id)))
  );
CREATE POLICY "injury_record_insert" ON public.injury_record FOR INSERT TO authenticated
  WITH CHECK (public.treats_academy_player(player_id) OR (NOT public.is_academy_player(player_id)
    AND (public.is_global_admin((SELECT auth.uid())) OR public.is_player_team_staff(player_id))));
CREATE POLICY "injury_record_update" ON public.injury_record FOR UPDATE TO authenticated
  USING (public.treats_academy_player(player_id) OR (NOT public.is_academy_player(player_id)
    AND (public.is_global_admin((SELECT auth.uid())) OR public.is_player_team_staff(player_id))))
  WITH CHECK (public.treats_academy_player(player_id) OR (NOT public.is_academy_player(player_id)
    AND (public.is_global_admin((SELECT auth.uid())) OR public.is_player_team_staff(player_id))));
CREATE POLICY "injury_record_delete" ON public.injury_record FOR DELETE TO authenticated
  USING (public.treats_academy_player(player_id) OR (NOT public.is_academy_player(player_id)
    AND (public.is_global_admin((SELECT auth.uid())) OR public.is_player_team_staff(player_id))));

-- ---------------------------------------------------------------------------
-- 5. Recruitment
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  birth_date date,
  age_group text NOT NULL CHECK (age_group ~ '^U[0-9]{1,2}$'),
  position text,
  current_club text,
  stage text NOT NULL DEFAULT 'seen' CHECK (stage IN ('seen', 'watching', 'trial', 'signed', 'not_now')),
  next_step text,
  decision_on date,
  registration_checked_on date,
  parents_agreed_on date,
  medical_received_on date,
  decision_explained_on date,
  -- A child who never signs is not kept on file for ever.
  delete_after date NOT NULL DEFAULT (current_date + interval '12 months')::date,
  created_by uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_prospects_academy_idx ON public.academy_prospects (academy_id, stage);

CREATE TABLE public.academy_scout_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.academy_prospects(id) ON DELETE CASCADE,
  seen_on date NOT NULL DEFAULT current_date,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  advice text NOT NULL CHECK (advice IN ('trial', 'watch_again', 'not_now')),
  author_id uuid DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT public.my_name(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_scout_reports_prospect_idx ON public.academy_scout_reports (prospect_id);

CREATE TABLE public.academy_trial_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid NOT NULL REFERENCES public.academy_prospects(id) ON DELETE CASCADE,
  played_on date NOT NULL DEFAULT current_date,
  opponent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_trial_matches_prospect_idx ON public.academy_trial_matches (prospect_id);

CREATE OR REPLACE FUNCTION public.academy_trial_ready()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.stage = 'trial' AND (NEW.registration_checked_on IS NULL OR NEW.parents_agreed_on IS NULL
     OR NEW.medical_received_on IS NULL OR NEW.decision_explained_on IS NULL) THEN
    RAISE EXCEPTION 'trial_checks_missing' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_trial_ready BEFORE INSERT OR UPDATE ON public.academy_prospects FOR EACH ROW EXECUTE FUNCTION public.academy_trial_ready();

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
  IF v_age <> 'U11' AND (SELECT COUNT(*) FROM public.academy_trial_matches m WHERE m.prospect_id = NEW.prospect_id) >= v_limit THEN
    RAISE EXCEPTION 'trial_limit' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_trial_match_limit BEFORE INSERT ON public.academy_trial_matches FOR EACH ROW EXECUTE FUNCTION public.academy_trial_match_limit();

CREATE OR REPLACE FUNCTION public.scouted_by_me(p_prospect uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.academy_prospects p WHERE p.id = p_prospect AND public.is_academy_member(p.academy_id, ARRAY['scout'])
      AND (p.created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.academy_scout_reports r WHERE r.prospect_id = p.id AND r.author_id = auth.uid()))
  );
$$;
CREATE OR REPLACE FUNCTION public.runs_prospect(p_prospect uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_prospects p WHERE p.id = p_prospect AND public.is_academy_head(p.academy_id));
$$;

ALTER TABLE public.academy_prospects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_scout_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_trial_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "academy_prospects_select" ON public.academy_prospects FOR SELECT TO authenticated
  USING (public.is_academy_head(academy_id) OR (public.is_academy_member(academy_id, ARRAY['scout']) AND created_by = (SELECT auth.uid())) OR public.scouted_by_me(id));
CREATE POLICY "academy_prospects_insert" ON public.academy_prospects FOR INSERT TO authenticated
  WITH CHECK (public.is_academy_head(academy_id) OR (stage IN ('seen', 'watching') AND created_by = (SELECT auth.uid()) AND public.is_academy_member(academy_id, ARRAY['scout'])));
CREATE POLICY "academy_prospects_update" ON public.academy_prospects FOR UPDATE TO authenticated
  USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));
CREATE POLICY "academy_prospects_delete" ON public.academy_prospects FOR DELETE TO authenticated USING (public.is_academy_head(academy_id));
CREATE POLICY "academy_scout_reports_select" ON public.academy_scout_reports FOR SELECT TO authenticated
  USING (author_id = (SELECT auth.uid()) OR public.runs_prospect(prospect_id));
CREATE POLICY "academy_scout_reports_insert" ON public.academy_scout_reports FOR INSERT TO authenticated
  WITH CHECK (author_id = (SELECT auth.uid()) AND (public.runs_prospect(prospect_id) OR public.scouted_by_me(prospect_id)));
CREATE POLICY "academy_trial_matches_select" ON public.academy_trial_matches FOR SELECT TO authenticated USING (public.runs_prospect(prospect_id));
CREATE POLICY "academy_trial_matches_insert" ON public.academy_trial_matches FOR INSERT TO authenticated WITH CHECK (public.runs_prospect(prospect_id));
CREATE POLICY "academy_trial_matches_delete" ON public.academy_trial_matches FOR DELETE TO authenticated USING (public.runs_prospect(prospect_id));

CREATE OR REPLACE FUNCTION public.delete_expired_prospects()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows integer;
BEGIN
  DELETE FROM public.academy_prospects WHERE delete_after < current_date AND stage <> 'signed';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Wellbeing: report a concern to the academy's officer. Case notes stay in the Scottish FA's COMET system.
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_concerns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  number integer GENERATED ALWAYS AS IDENTITY,
  player_id uuid REFERENCES public.players(id) ON DELETE SET NULL,
  about text,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  reporter_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reporter_name text NOT NULL,
  reported_at timestamptz NOT NULL DEFAULT now(),
  alerted_at timestamptz,
  received_at timestamptz,
  received_by_name text,
  comet_reference text,
  recorded_at timestamptz
);
CREATE INDEX academy_concerns_academy_idx ON public.academy_concerns (academy_id, reported_at DESC);

CREATE TABLE public.academy_concern_openings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  concern_id uuid NOT NULL REFERENCES public.academy_concerns(id) ON DELETE CASCADE,
  opened_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  opened_by_name text NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academy_concern_openings_concern_idx ON public.academy_concern_openings (concern_id);

-- No rule on purpose: nobody reaches these rows except through the functions below.
ALTER TABLE public.academy_concerns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_concern_openings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.report_concern(p_academy uuid, p_player uuid, p_about text, p_body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_user IS NULL OR NOT (
    public.is_academy_member(p_academy)
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.academy_id = p_academy AND public.coaches_academy_team(s.team_id))
    OR EXISTS (SELECT 1 FROM public.user_players up JOIN public.players p ON p.id = up.player_id JOIN public.academy_squads s ON s.team_id = p.team_id
               WHERE up.user_id = v_user AND s.academy_id = p_academy)
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.academies a WHERE a.id = p_academy AND a.concerns_enabled) THEN
    RAISE EXCEPTION 'concerns_off' USING ERRCODE = '22023';
  END IF;
  -- An officer may have left since concerns were switched on. Refuse, so that nobody believes a report was received.
  IF NOT EXISTS (SELECT 1 FROM public.user_academies ua WHERE ua.academy_id = p_academy AND ua.role IN ('academy_welfare_officer', 'welfare_officer')
                 AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)) THEN
    RAISE EXCEPTION 'no_officer' USING ERRCODE = '22023';
  END IF;
  IF p_player IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = p_player AND s.academy_id = p_academy
  ) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_concerns (academy_id, player_id, about, body, reporter_id, reporter_name)
  VALUES (p_academy, p_player, NULLIF(btrim(COALESCE(p_about, '')), ''), btrim(p_body), v_user, public.my_name())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- The officer's list, without names or words: those appear only when a concern is opened.
CREATE OR REPLACE FUNCTION public.list_concerns(p_academy uuid)
RETURNS TABLE (id uuid, number integer, reported_at timestamptz, received_at timestamptz, received_by_name text, comet_reference text, recorded_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, c.number, c.reported_at, c.received_at, c.received_by_name, c.comet_reference, c.recorded_at
  FROM public.academy_concerns c WHERE c.academy_id = p_academy AND public.is_wellbeing_officer(p_academy)
  ORDER BY c.recorded_at IS NOT NULL, c.reported_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.open_concern(p_concern uuid)
RETURNS TABLE (player_name text, about text, body text, reporter_name text, reported_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy uuid;
BEGIN
  SELECT c.academy_id INTO v_academy FROM public.academy_concerns c WHERE c.id = p_concern;
  IF v_academy IS NULL OR NOT public.is_wellbeing_officer(v_academy) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_concern_openings (concern_id, opened_by, opened_by_name) VALUES (p_concern, auth.uid(), public.my_name());
  UPDATE public.academy_concerns c SET received_at = now(), received_by_name = public.my_name() WHERE c.id = p_concern AND c.received_at IS NULL;
  RETURN QUERY SELECT p.name, c.about, c.body, c.reporter_name, c.reported_at
    FROM public.academy_concerns c LEFT JOIN public.players p ON p.id = c.player_id WHERE c.id = p_concern;
END;
$$;

CREATE OR REPLACE FUNCTION public.concern_openings(p_academy uuid)
RETURNS TABLE (number integer, opened_by_name text, opened_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.number, o.opened_by_name, o.opened_at FROM public.academy_concern_openings o JOIN public.academy_concerns c ON c.id = o.concern_id
  WHERE c.academy_id = p_academy AND public.is_wellbeing_officer(p_academy) ORDER BY o.opened_at DESC LIMIT 100;
$$;

CREATE OR REPLACE FUNCTION public.mark_concern_recorded(p_concern uuid, p_comet_reference text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF btrim(COALESCE(p_comet_reference, '')) = '' THEN
    RAISE EXCEPTION 'reference_needed' USING ERRCODE = '22023';
  END IF;
  UPDATE public.academy_concerns c SET comet_reference = btrim(p_comet_reference), recorded_at = now()
  WHERE c.id = p_concern AND c.received_at IS NOT NULL AND public.is_wellbeing_officer(c.academy_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- For the email step alone: who to tell about a concern this person has just reported. Answers once.
CREATE OR REPLACE FUNCTION public.claim_concern_alert(p_concern uuid, p_reporter uuid)
RETURNS TABLE (email text, academy_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_academy uuid;
BEGIN
  UPDATE public.academy_concerns c SET alerted_at = now()
  WHERE c.id = p_concern AND c.reporter_id = p_reporter AND c.alerted_at IS NULL RETURNING c.academy_id INTO v_academy;
  IF v_academy IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY SELECT DISTINCT p.email, v_academy FROM public.user_academies ua JOIN public.profiles p ON p.id = ua.user_id
    WHERE ua.academy_id = v_academy AND ua.role IN ('academy_welfare_officer', 'welfare_officer')
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND p.email IS NOT NULL;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Standards, held as data so a season's rules can change without the app changing
-- ---------------------------------------------------------------------------
CREATE TABLE public.academy_standards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  framework text NOT NULL,
  level text NOT NULL,
  season text NOT NULL,
  code text NOT NULL,
  title text NOT NULL,
  -- Set when the app can count the evidence itself.
  measure text CHECK (measure IN ('parent_reviews', 'growth')),
  target integer,
  sort integer NOT NULL DEFAULT 0,
  UNIQUE (framework, level, season, title)
);
CREATE TABLE public.academy_evidence (
  academy_id uuid NOT NULL REFERENCES public.academies(id) ON DELETE CASCADE,
  standard_id uuid NOT NULL REFERENCES public.academy_standards(id) ON DELETE CASCADE,
  summary text NOT NULL CHECK (length(btrim(summary)) BETWEEN 1 AND 1000),
  owner_name text,
  current_until date,
  updated_by_name text NOT NULL DEFAULT public.my_name(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (academy_id, standard_id)
);
ALTER TABLE public.academy_standards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_evidence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "academy_standards_select" ON public.academy_standards FOR SELECT TO authenticated USING (true);
CREATE POLICY "academy_standards_write" ON public.academy_standards FOR ALL TO authenticated
  USING (public.is_global_admin((SELECT auth.uid()))) WITH CHECK (public.is_global_admin((SELECT auth.uid())));
CREATE POLICY "academy_evidence_select" ON public.academy_evidence FOR SELECT TO authenticated USING (public.is_academy_head(academy_id));
CREATE POLICY "academy_evidence_write" ON public.academy_evidence FOR ALL TO authenticated
  USING (public.is_academy_head(academy_id)) WITH CHECK (public.is_academy_head(academy_id));

-- In our own words, from the Scottish FA's 2025/26 minimum criteria, the latest published. A selection, not
-- every criterion. Performance shares the wording of Performance (Progressive) for the ones listed here.
INSERT INTO public.academy_standards (framework, level, season, code, title, measure, target, sort)
SELECT 'cas', l.level, '2025/26', s.code, s.title, s.measure, s.target, s.sort
FROM (VALUES
  ('elite', '1.1', 'Three-year academy development plan', NULL, NULL::integer, 10),
  ('elite', '1.4', 'Introduction meeting for players and parents at the start of the season', NULL, NULL, 20),
  ('elite', '1.5', 'Four player assessments a season, two of them with a parent', 'parent_reviews', 2, 30),
  ('elite', '1.8', 'Written education plan, reviewed every year', NULL, NULL, 40),
  ('elite', '2.8', '15 hours of CPD a year for full-time coaches', NULL, NULL, 50),
  ('performance_progressive', '1.1', 'Three-year academy development plan', NULL, NULL, 10),
  ('performance_progressive', '1.3', 'Introduction meeting for players and parents at the start of the season', NULL, NULL, 20),
  ('performance_progressive', '1.4', 'Two player assessments a season with coach and parent', 'parent_reviews', 2, 30),
  ('performance_progressive', '1.6', 'Written education plan, reviewed every year', NULL, NULL, 40),
  ('performance_progressive', '2.7', '15 hours of CPD a year for full-time coaches', NULL, NULL, 50)
) AS s(only_level, code, title, measure, target, sort)
JOIN (VALUES ('elite', 'elite'), ('performance_progressive', 'performance_progressive'), ('performance', 'performance_progressive')) AS l(level, wording)
  ON l.wording = s.only_level
UNION ALL
SELECT 'cas', l.level, '2025/26', s.code, s.title, s.measure, NULL, s.sort
FROM (VALUES
  ('4.2', 'Scouts qualified in talent identification', NULL, 60),
  ('4.5', 'Written recruitment plan', NULL, 70),
  ('4.6', 'Recruitment and exit database', NULL, 80),
  ('4.7', 'Player identification and evaluation system', NULL, 90)
) AS s(code, title, measure, sort) CROSS JOIN (VALUES ('elite'), ('performance_progressive'), ('performance')) AS l(level)
UNION ALL
SELECT 'cas', l.level, '2025/26', s.code, s.title, s.measure, NULL, s.sort
FROM (VALUES
  ('5.1', 'Child wellbeing and protection policy, signed by staff every year', NULL, 100),
  ('5.2', 'Codes of conduct signed by players and parents every season', NULL, 110),
  ('5.3', 'Named child wellbeing and protection officer', NULL, 120),
  ('5.4', 'Wellbeing training refreshed every three years', NULL, 130),
  ('5.5', 'Yearly self-assessment against the sportscotland wellbeing standards', NULL, 140),
  ('5.6', 'Ways for young people to be heard', NULL, 150),
  ('5.7', 'Safe recruitment, with PVG membership for every regulated role', NULL, 160),
  ('7.5', 'Medical screening at every age level', NULL, 170),
  ('7.5', 'Growth and maturation monitored at every age level', 'growth', 180),
  ('7.10', 'Quarterly science and medicine reports to the Scottish FA', NULL, 190)
) AS s(code, title, measure, sort) CROSS JOIN (VALUES ('elite'), ('performance_progressive'), ('performance')) AS l(level)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 8. What a family sees
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.academy_family_plan(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_academy record;
  v_relationship text;
BEGIN
  SELECT up.relationship INTO v_relationship FROM public.user_players up WHERE up.user_id = v_user AND up.player_id = p_player LIMIT 1;
  IF v_relationship IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT a.id, a.name, a.concerns_enabled, t.name AS team INTO v_academy
  FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
  JOIN public.teams t ON t.id = p.team_id WHERE p.id = p_player;
  IF v_academy.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object(
    'academyId', v_academy.id, 'academyName', v_academy.name, 'teamName', v_academy.team,
    'concernsOpen', v_academy.concerns_enabled, 'isParent', v_relationship <> 'self',
    'goals', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'corner', g.corner, 'status', g.status) ORDER BY g.created_at)
      FROM public.academy_goals g WHERE g.player_id = p_player AND g.status <> 'dropped'), '[]'::jsonb),
    'notes', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'author', n.author_name, 'at', n.created_at, 'goalId', n.goal_id) ORDER BY n.created_at DESC)
      FROM (SELECT * FROM public.academy_notes x WHERE x.player_id = p_player AND x.audience = 'family' ORDER BY x.created_at DESC LIMIT 30) n), '[]'::jsonb),
    'change', (SELECT jsonb_build_object('what', c.what, 'until', c.ends_on) FROM public.academy_training_changes c
      WHERE c.player_id = p_player AND c.ended_at IS NULL AND c.starts_on <= current_date AND c.ends_on >= current_date ORDER BY c.created_at DESC LIMIT 1),
    'nextReview', (SELECT jsonb_build_object('id', r.id, 'dueOn', r.due_on, 'time', to_char(r.meeting_time, 'HH24:MI'), 'place', r.place, 'withParent', r.with_parent,
        'coming', r.parent_coming_at IS NOT NULL,
        'myWords', (SELECT v.body FROM public.academy_review_voices v WHERE v.review_id = r.id AND v.author_id = v_user LIMIT 1))
      FROM public.academy_reviews r WHERE r.player_id = p_player AND r.coach_signed_at IS NULL LIMIT 1),
    'reviews', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'on', r.coach_signed_at, 'agreed', r.agreed, 'coach', r.coach_name,
        'parentSigned', r.parent_signed_at IS NOT NULL) ORDER BY r.coach_signed_at DESC)
      FROM public.academy_reviews r WHERE r.player_id = p_player AND r.coach_signed_at IS NOT NULL), '[]'::jsonb)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 9. Who may call what
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.academy_squads, public.academy_goals, public.academy_notes, public.academy_reviews, public.academy_review_voices,
  public.academy_training_changes, public.academy_growth, public.academy_play_down, public.academy_prospects, public.academy_scout_reports,
  public.academy_trial_matches, public.academy_concerns, public.academy_concern_openings, public.academy_standards, public.academy_evidence
  FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, DELETE ON public.academy_squads TO authenticated;
-- A goal's player, and who wrote what and when, cannot be changed afterwards.
GRANT SELECT ON public.academy_goals, public.academy_notes, public.academy_reviews, public.academy_review_voices, public.academy_training_changes TO authenticated;
GRANT INSERT (player_id, title, corner, status), UPDATE (title, corner, status, updated_at) ON public.academy_goals TO authenticated;
GRANT INSERT (player_id, goal_id, body, audience) ON public.academy_notes TO authenticated;
GRANT INSERT (player_id, due_on, meeting_time, place, with_parent), UPDATE (due_on, meeting_time, place, with_parent, agreed) ON public.academy_reviews TO authenticated;
GRANT INSERT (player_id, what, starts_on, ends_on), UPDATE (ended_at) ON public.academy_training_changes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_growth TO authenticated;
GRANT SELECT, INSERT (player_id, status, submitted_on, approved_on), UPDATE (status, submitted_on, approved_on) ON public.academy_play_down TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_prospects TO authenticated;
GRANT SELECT, INSERT (prospect_id, seen_on, body, advice) ON public.academy_scout_reports TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.academy_trial_matches TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_standards, public.academy_evidence TO authenticated;
GRANT ALL ON public.academy_squads, public.academy_goals, public.academy_notes, public.academy_reviews, public.academy_review_voices,
  public.academy_training_changes, public.academy_growth, public.academy_play_down, public.academy_prospects, public.academy_scout_reports,
  public.academy_trial_matches, public.academy_standards, public.academy_evidence TO service_role;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'is_academy_member(uuid, text[])', 'has_academy_role(uuid, uuid, text[])', 'is_academy_head(uuid)', 'is_wellbeing_officer(uuid)',
    'is_academy_player(uuid)', 'coaches_academy_team(uuid)', 'coaches_academy_player(uuid)', 'treats_academy_player(uuid)', 'safeguards_player(uuid)',
    'measures_academy_player(uuid)', 'my_name()', 'create_academy(uuid, text, text)', 'add_academy_person(uuid, text, text, uuid[])',
    'get_academy_people(uuid)', 'academy_players(uuid)', 'save_review_voice(uuid, text)', 'sign_review_as_coach(uuid, date, boolean)',
    'sign_review_as_parent(uuid)', 'answer_review_invite(uuid, boolean)', 'academy_growth_list(uuid)', 'academy_load(uuid)',
    'scouted_by_me(uuid)', 'runs_prospect(uuid)', 'report_concern(uuid, uuid, text, text)', 'list_concerns(uuid)', 'open_concern(uuid)',
    'concern_openings(uuid)', 'mark_concern_recorded(uuid, text)', 'academy_family_plan(uuid)']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['claim_concern_alert(uuid, uuid)', 'delete_expired_prospects()', 'academy_squad_from_own_club()',
    'academy_concerns_need_officer()', 'academy_trial_ready()', 'academy_trial_match_limit()']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('delete-expired-prospects', '17 3 * * *', 'SELECT public.delete_expired_prospects()');
  END IF;
END;
$$;
