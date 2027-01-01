-- What staff say they have trained in: coaching badges, courses, first aid and other qualifications.
--
-- What is decided here, not on the screens:
--   * each person adds, changes and removes their own, and nobody else's. Nobody can add for someone else;
--   * only somebody who works with a team, club or academy can add one. Anyone can still read and remove what they added before;
--   * they are read by whoever already sees that person in a team's or academy's staff list. Families are not part of it;
--   * they are the person's own word. What an academy has checked stays in its staff checks, and the two never mix.

CREATE TABLE public.staff_qualifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('badge', 'first_aid', 'wellbeing', 'course', 'other')),
  title text NOT NULL CHECK (title = btrim(title) AND length(title) BETWEEN 2 AND 120),
  awarded_by text CHECK (awarded_by = btrim(awarded_by) AND length(awarded_by) BETWEEN 1 AND 120),
  got_on date,
  runs_out_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (runs_out_on >= got_on)
);
CREATE INDEX staff_qualifications_user ON public.staff_qualifications (user_id);
ALTER TABLE public.staff_qualifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_qualifications FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.staff_qualifications TO service_role;

-- Whether the person asking works anywhere: with a team, for a club or in an academy.
CREATE FUNCTION public.works_as_staff()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'helper', 'team_helper'))
    OR EXISTS (SELECT 1 FROM public.user_staff us WHERE us.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.team_staff ts WHERE ts.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_academies ua WHERE ua.user_id = auth.uid() AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)));
$$;

CREATE FUNCTION public.my_qualifications()
RETURNS TABLE (id uuid, kind text, title text, awarded_by text, got_on date, runs_out_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.id, q.kind, q.title, q.awarded_by, q.got_on, q.runs_out_on FROM public.staff_qualifications q WHERE q.user_id = auth.uid() ORDER BY q.id;
$$;

-- Adds one, or changes one of your own when its id is given.
CREATE FUNCTION public.save_my_qualification(p_kind text, p_title text, p_awarded_by text DEFAULT NULL, p_got_on date DEFAULT NULL, p_runs_out_on date DEFAULT NULL, p_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE saved uuid;
BEGIN
  IF NOT public.works_as_staff() THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  -- A day's grace, because the database keeps UTC and the person may not.
  IF p_got_on > current_date + 1 THEN RAISE EXCEPTION 'said: The day you got it can''t be in the future.' USING ERRCODE = '23514'; END IF;
  IF p_runs_out_on < p_got_on THEN RAISE EXCEPTION 'said: It can''t run out before you got it.' USING ERRCODE = '23514'; END IF;
  IF p_id IS NULL THEN
    -- One at a time for each person, so that two presses can't both pass the limit.
    PERFORM pg_advisory_xact_lock(hashtextextended('qualifications:' || auth.uid(), 0));
    IF (SELECT count(*) FROM public.staff_qualifications q WHERE q.user_id = auth.uid()) >= 60 THEN
      RAISE EXCEPTION 'said: You can list up to 60. Remove one you no longer need first.' USING ERRCODE = '23514';
    END IF;
    INSERT INTO public.staff_qualifications (user_id, kind, title, awarded_by, got_on, runs_out_on)
    VALUES (auth.uid(), p_kind, btrim(p_title), NULLIF(btrim(p_awarded_by), ''), p_got_on, p_runs_out_on) RETURNING id INTO saved;
  ELSE
    UPDATE public.staff_qualifications q SET kind = p_kind, title = btrim(p_title), awarded_by = NULLIF(btrim(p_awarded_by), ''), got_on = p_got_on, runs_out_on = p_runs_out_on, updated_at = now()
    WHERE q.id = p_id AND q.user_id = auth.uid() RETURNING q.id INTO saved;
    IF saved IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  END IF;
  RETURN saved;
END $$;

CREATE FUNCTION public.remove_my_qualification(p_id uuid)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH gone AS (DELETE FROM public.staff_qualifications q WHERE q.id = p_id AND q.user_id = auth.uid() RETURNING 1) SELECT EXISTS (SELECT 1 FROM gone);
$$;

-- For the people in a staff list, to whoever may read that list: team_people() and academy_staff_list() decide.
CREATE FUNCTION public.team_qualifications(p_teams uuid[])
RETURNS TABLE (person uuid, id uuid, kind text, title text, awarded_by text, got_on date, runs_out_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.user_id, q.id, q.kind, q.title, q.awarded_by, q.got_on, q.runs_out_on FROM public.staff_qualifications q
  WHERE q.user_id IN (SELECT tp.person FROM public.team_people(p_teams) tp) ORDER BY q.id;
$$;
CREATE FUNCTION public.academy_qualifications(p_academy uuid)
RETURNS TABLE (person uuid, id uuid, kind text, title text, awarded_by text, got_on date, runs_out_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT q.user_id, q.id, q.kind, q.title, q.awarded_by, q.got_on, q.runs_out_on FROM public.staff_qualifications q
  WHERE q.user_id IN (SELECT sl.user_id FROM public.academy_staff_list(p_academy) sl) ORDER BY q.id;
$$;

REVOKE ALL ON FUNCTION public.works_as_staff(), public.my_qualifications(), public.save_my_qualification(text, text, text, date, date, uuid), public.remove_my_qualification(uuid),
  public.team_qualifications(uuid[]), public.academy_qualifications(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.works_as_staff(), public.my_qualifications(), public.save_my_qualification(text, text, text, date, date, uuid), public.remove_my_qualification(uuid),
  public.team_qualifications(uuid[]), public.academy_qualifications(uuid) TO authenticated, service_role;
