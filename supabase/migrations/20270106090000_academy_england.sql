-- The rest of the academy follows the academy's own rulebook: its levels, its standards, who may play down, where birth
-- quarters start and which system holds a concern's case notes. A nation whose rule we haven't found says so.

-- ---------------------------------------------------------------------------
-- 1. What each rulebook says
-- ---------------------------------------------------------------------------
ALTER TABLE public.academy_rulebooks
  ADD COLUMN level_label text,
  ADD COLUMN levels jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(levels) = 'array'),
  ADD COLUMN standards_from text,
  ADD COLUMN play_down_by text,
  ADD COLUMN play_down_opens smallint[],
  ADD COLUMN case_system text;
COMMENT ON COLUMN public.academy_rulebooks.levels IS 'The levels an academy can hold, best first: [{"value": "category1", "label": "Category 1"}]. academies.level is one of these values.';
COMMENT ON COLUMN public.academy_rulebooks.standards_from IS 'Whose standards are listed, in words that follow "Written in our own words from". Empty means none are listed yet.';
COMMENT ON COLUMN public.academy_rulebooks.play_down_by IS 'Who approves a player playing down an age group, for three months at a time. Empty means no rule was found, and nothing can be recorded.';
COMMENT ON COLUMN public.academy_rulebooks.play_down_opens IS 'The months applications open.';
COMMENT ON COLUMN public.academy_rulebooks.case_system IS 'The association''s own system for case notes. Empty means the club''s own.';

UPDATE public.academy_rulebooks SET level_label = 'Club Academy Scotland level',
  levels = '[{"value":"elite","label":"Elite"},{"value":"performance_progressive","label":"Performance (Progressive)"},{"value":"performance","label":"Performance"},{"value":"advanced_youth","label":"Advanced Youth"}]',
  standards_from = 'the Scottish FA''s 2025/26 minimum criteria', play_down_by = 'The Scottish FA', play_down_opens = '{1,4,7,10}', case_system = 'COMET'
WHERE framework = 'cas';
UPDATE public.academy_rulebooks SET level_label = 'Academy category',
  levels = '[{"value":"category1","label":"Category 1"},{"value":"category2","label":"Category 2"},{"value":"category3","label":"Category 3"},{"value":"category4","label":"Category 4"}]',
  standards_from = 'the Premier League''s 2026/27 youth development rules, which EFL academies should check against the EFL''s own'
WHERE framework = 'eppp';

-- ---------------------------------------------------------------------------
-- 2. An academy's level is one of its rulebook's
-- ---------------------------------------------------------------------------
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_level_check;

CREATE FUNCTION public.academy_level_known(p_framework text, p_level text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_rulebooks r WHERE r.framework = p_framework AND r.levels @> jsonb_build_array(jsonb_build_object('value', p_level)));
$$;

CREATE OR REPLACE FUNCTION public.academy_changes_rulebook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Players followed under one set of rules may not fit the other.
  IF EXISTS (SELECT 1 FROM public.academy_prospects p WHERE p.academy_id = NEW.id AND p.stage <> 'signed') THEN
    RAISE EXCEPTION 'rulebook_in_use' USING ERRCODE = '23514';
  END IF;
  -- One nation's level means nothing in another.
  IF NEW.level IS NOT DISTINCT FROM OLD.level AND NOT public.academy_level_known(NEW.framework, NEW.level) THEN
    NEW.level := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.academy_checks_level()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.level IS NOT NULL AND NOT public.academy_level_known(NEW.framework, NEW.level) THEN
    RAISE EXCEPTION 'level_unknown' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
-- Triggers run in name order: this one after academy_changes_rulebook has cleared a level that no longer fits.
CREATE TRIGGER academy_checks_level BEFORE INSERT OR UPDATE OF framework, level ON public.academies FOR EACH ROW EXECUTE FUNCTION public.academy_checks_level();

CREATE OR REPLACE FUNCTION public.create_academy(p_club uuid, p_name text, p_level text, p_framework text DEFAULT NULL)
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
  IF NOT EXISTS (SELECT 1 FROM public.academy_rulebooks r WHERE r.framework = p_framework) THEN
    RAISE EXCEPTION 'rulebook_needed' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.academies a WHERE a.club_id = p_club) THEN
    RAISE EXCEPTION 'already_has_academy' USING ERRCODE = '23505';
  END IF;
  INSERT INTO public.academies (name, club_id, framework, level) VALUES (btrim(p_name), p_club, p_framework, p_level) RETURNING id INTO v_id;
  INSERT INTO public.user_academies (user_id, academy_id, role) VALUES (v_user, v_id, 'academy_admin');
  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Playing down: an approval is only kept where somebody gives one
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.play_down_has_a_rule()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
    JOIN public.academy_rulebooks r ON r.framework = a.framework WHERE p.id = NEW.player_id AND r.play_down_by IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'no_play_down_rule' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER play_down_has_a_rule BEFORE INSERT ON public.academy_play_down FOR EACH ROW EXECUTE FUNCTION public.play_down_has_a_rule();

-- ---------------------------------------------------------------------------
-- 4. Birth quarters count from the month the rulebook's year starts
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.academy_ages(p_academy uuid)
RETURNS TABLE (player_id uuid, age numeric, quarter integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, ROUND((current_date - p.date_of_birth) / 365.25, 1),
    ((EXTRACT(MONTH FROM p.date_of_birth)::integer - r.year_starts + 12) % 12) / 3 + 1
  FROM public.academies a JOIN public.academy_rulebooks r ON r.framework = a.framework
  JOIN public.academy_squads s ON s.academy_id = a.id JOIN public.players p ON p.team_id = s.team_id
  WHERE a.id = p_academy AND p.date_of_birth IS NOT NULL AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
    AND (public.coaches_academy_team(s.team_id) OR public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']));
$$;

-- ---------------------------------------------------------------------------
-- 5. England's standards, by category
-- ---------------------------------------------------------------------------
-- In our own words, from the Premier League Youth Development Rules 2026/27; the code is the rule's number. A selection, not
-- every rule. Growth isn't counted by the app here: the rules ask for it but don't say how often.
INSERT INTO public.academy_standards (framework, level, season, code, title, measure, target, sort)
SELECT 'eppp', 'category' || c.n, '2026/27', s.code, s.title, s.measure, s.target, s.sort
FROM (VALUES
  ('{1,2,3,4}'::int[], '31', 'Vision, playing philosophy and coaching philosophy, approved by the club''s board every year', NULL, NULL::integer, 10),
  ('{1,2,3,4}', '34', 'Academy performance plan, approved by the club''s board every year', NULL, NULL, 20),
  ('{1,2,3,4}', '44', 'Each player''s development record updated within seven days of a match or test, and open to parents', NULL, NULL, 30),
  ('{1,2,3}', '45', 'Reviews by all the staff who work with a player: every 12 weeks at under 9 to under 11, every six at under 12 to under 18', NULL, NULL, 40),
  ('{4}', '45', 'Reviews by all the staff who work with a player, every six weeks up to under 18', NULL, NULL, 40),
  ('{1,2,3,4}', '47', 'Four meetings a season with each player up to under 18', NULL, NULL, 50),
  ('{1,2,3,4}', '50', 'Two meetings a year with the parents of each player under 18', 'parent_reviews', 2, 60),
  ('{1,2,3,4}', '52', 'Yearly written report to parents, between 1 May and 30 June', NULL, NULL, 70),
  ('{1,2,3,4}', '63', 'Full-time academy manager', NULL, NULL, 80),
  ('{1,2,3,4}', '86', 'Five hours of in-service training a year and current first aid for every coach', NULL, NULL, 90),
  ('{1,2,3,4}', '88', 'Coach expertise framework, approved by the technical board', NULL, NULL, 100),
  ('{1,2,3,4}', '107', 'Full-time senior academy physiotherapist', NULL, NULL, 110),
  ('{1,2,3,4}', '111', 'Academy doctor available at the academy at least once a week', NULL, NULL, 120),
  ('{1,2}', '117', 'Full-time head of education', NULL, NULL, 130),
  ('{3}', '117', 'Head of education for at least 20 hours a week', NULL, NULL, 130),
  ('{1,2}', '119', 'Full-time head of recruitment', NULL, NULL, 140),
  ('{3,4}', '119', 'Head of recruitment, at least part time', NULL, NULL, 140),
  ('{1,2,3}', '121', 'Full-time lead for life skills, joining and leaving', NULL, NULL, 150),
  ('{4}', '122', 'Named member of staff for life skills, joining and leaving', NULL, NULL, 150),
  ('{1}', '130', 'Weekly coaching: 4 rising to 8 hours at under 9 to under 11, 8 rising to 12 at under 12 to under 16, 14 falling to 12 after that', NULL, NULL, 160),
  ('{2}', '130', 'Weekly coaching: 4 rising to 6 hours at under 9 to under 11, 7 rising to 12 at under 12 to under 16, 14 falling to 12 after that', NULL, NULL, 160),
  ('{3}', '130', 'Weekly coaching: 4 hours at under 9 to under 11, 5 rising to 7 at under 12 to under 16, 12 after that', NULL, NULL, 160),
  ('{4}', '130', 'Weekly coaching: 14 falling to 12 hours', NULL, NULL, 160),
  ('{1,2,3,4}', '133', 'A coach for every ten players in each session, or every eight in Category 1''s full-time model', NULL, NULL, 170),
  ('{1,2,3}', '161', 'Half the playing time for every fit player at under 9 to under 11', NULL, NULL, 180),
  ('{1,2,3}', '176', 'Half the playing time for every fit player at under 12 to under 14', NULL, NULL, 190),
  ('{1,2,3}', '177', '20 matches a season for every fit player at under 15 and under 16', NULL, NULL, 200),
  ('{1,2,3,4}', '200', 'Named member of staff who works with each player''s school', NULL, NULL, 210),
  ('{1,2,3}', '203', 'Written contact with each part-time player''s school three times a school year', NULL, NULL, 220),
  ('{1,2,3,4}', '214', 'Personal development and life skills curriculum', NULL, NULL, 230),
  ('{1,2,3,4}', '218', 'Induction event for players and parents before the season', NULL, NULL, 240),
  ('{1,2,3,4}', '222', 'Written strategies for joining and leaving, with three years of support for older players who leave', NULL, NULL, 250),
  ('{1,2,3,4}', '226', 'Mental health and wellbeing plan, with a lead appointed by the board', NULL, NULL, 260),
  ('{1,2,3,4}', '229', 'Named academy safeguarding officer', NULL, NULL, 270),
  ('{1,2,3,4}', '234', 'Medical screening suited to age', NULL, NULL, 280),
  ('{1,2,3}', '234', 'Growth and maturation measured', NULL, NULL, 290),
  ('{1,2,3,4}', '234', 'Heart screening from under 15', NULL, NULL, 300),
  ('{1}', '234', 'Psychological profiling', NULL, NULL, 310),
  ('{1,2,3,4}', '240', 'Defibrillator and trauma equipment at every venue', NULL, NULL, 320)
) AS s(categories, code, title, measure, target, sort)
CROSS JOIN LATERAL unnest(s.categories) AS c(n);

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['academy_level_known(text, text)', 'academy_checks_level()', 'play_down_has_a_rule()', 'academy_changes_rulebook()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
END;
$$;
