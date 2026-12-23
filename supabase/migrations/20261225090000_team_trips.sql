-- Trips away: the plan families read, what they send back, and what staff need with them.
--
-- Who sees what is decided here:
--   * a trip's plan is for the team's staff, and once it is shared, for the families of the players on it;
--   * medical, dietary and contact details are for the staff who look after players on the trip, and the parent who wrote them;
--   * a family never learns who else is on the trip, or their rooms;
--   * those details are cleared 28 days after the trip.

-- ---------------------------------------------------------------------------
-- 1. Who may plan, and who may read a child's details
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.runs_team_trips(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_global_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'))
    OR EXISTS (SELECT 1 FROM public.teams t JOIN public.user_clubs uc ON uc.club_id = t.club_id
      WHERE t.id = p_team AND uc.user_id = auth.uid() AND uc.role IN ('club_admin', 'club_chair'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
      AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_admin', 'academy_coach', 'physio', 'academy_welfare_officer', 'welfare_officer'])));
$$;

-- Planning a trip is not a reason to read a child's medical notes, so club and system administrators are not here.
CREATE OR REPLACE FUNCTION public.cares_on_team_trips(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
      AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_coach', 'physio', 'academy_welfare_officer', 'welfare_officer'])));
$$;

-- ---------------------------------------------------------------------------
-- 2. The trip
-- ---------------------------------------------------------------------------
CREATE TABLE public.team_trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 120),
  destination text NOT NULL CHECK (btrim(destination) <> '' AND length(destination) <= 200),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  abroad boolean NOT NULL DEFAULT false,
  reply_by date,
  stay_name text CHECK (length(stay_name) <= 200),
  stay_address text CHECK (length(stay_address) <= 400),
  stay_phone text CHECK (length(stay_phone) <= 40),
  officer_name text CHECK (length(officer_name) <= 120),
  officer_phone text CHECK (length(officer_phone) <= 40),
  home_contact_name text CHECK (length(home_contact_name) <= 120),
  home_contact_phone text CHECK (length(home_contact_phone) <= 40),
  kit_list text CHECK (length(kit_list) <= 3000),
  info text CHECK (length(info) <= 5000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'shared', 'cancelled')),
  shared_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_trips_length CHECK (ends_on >= starts_on AND ends_on <= starts_on + 30),
  -- Families are never shown a trip with nobody named to call.
  CONSTRAINT team_trips_people_first CHECK (status = 'draft' OR (
    btrim(COALESCE(officer_name, '')) <> '' AND btrim(COALESCE(officer_phone, '')) <> ''
    AND btrim(COALESCE(home_contact_name, '')) <> '' AND btrim(COALESCE(home_contact_phone, '')) <> ''))
);
CREATE INDEX team_trips_team ON public.team_trips (team_id, starts_on);

CREATE TABLE public.team_trip_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.team_trips(id) ON DELETE CASCADE,
  day date NOT NULL,
  starts_at time NOT NULL,
  ends_at time,
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('travel', 'match', 'training', 'meal', 'stay', 'free', 'other')),
  title text NOT NULL CHECK (btrim(title) <> '' AND length(title) <= 160),
  place text CHECK (length(place) <= 300),
  detail text CHECK (length(detail) <= 1000)
);
CREATE INDEX team_trip_items_trip ON public.team_trip_items (trip_id, day, starts_at);

CREATE TABLE public.team_trip_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.team_trips(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 120),
  job text CHECK (length(job) <= 120),
  phone text CHECK (length(phone) <= 40),
  first_aider boolean NOT NULL DEFAULT false
);
CREATE INDEX team_trip_staff_trip ON public.team_trip_staff (trip_id);

CREATE TABLE public.team_trip_players (
  trip_id uuid NOT NULL REFERENCES public.team_trips(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  room text CHECK (length(room) <= 60),
  PRIMARY KEY (trip_id, player_id)
);
CREATE INDEX team_trip_players_player ON public.team_trip_players (player_id);

-- What a parent sends back. No role reads or writes this directly.
CREATE TABLE public.team_trip_replies (
  trip_id uuid NOT NULL,
  player_id uuid NOT NULL,
  going boolean NOT NULL,
  treatment_ok boolean,
  contact_one_name text, contact_one_phone text, contact_two_name text, contact_two_phone text,
  medical text, dietary text,
  passport_until date,
  replied_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  replied_by_name text NOT NULL,
  replied_at timestamptz NOT NULL DEFAULT now(),
  cleared_at timestamptz,
  PRIMARY KEY (trip_id, player_id),
  FOREIGN KEY (trip_id, player_id) REFERENCES public.team_trip_players(trip_id, player_id) ON DELETE CASCADE
);

CREATE TABLE public.team_trip_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.team_trips(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (btrim(label) <> '' AND length(label) <= 120),
  present uuid[] NOT NULL,
  expected uuid[] NOT NULL,
  counted_by_name text NOT NULL,
  counted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_trip_counts_trip ON public.team_trip_counts (trip_id, counted_at DESC);

CREATE OR REPLACE FUNCTION public.runs_trip(p_trip uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.team_trips t WHERE t.id = p_trip AND public.runs_team_trips(t.team_id));
$$;

-- ---------------------------------------------------------------------------
-- 3. Rules the tables keep for themselves
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.team_trip_kept_straight()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' THEN
    -- The plan would lose these without a word.
    IF EXISTS (SELECT 1 FROM public.team_trip_items i WHERE i.trip_id = NEW.id AND (i.day < NEW.starts_on OR i.day > NEW.ends_on)) THEN
      RAISE EXCEPTION 'items_outside_dates';
    END IF;
    -- Families have it: it can be cancelled, not made a secret again.
    IF OLD.status <> 'draft' AND NEW.status = 'draft' THEN
      RAISE EXCEPTION 'already_shared';
    END IF;
  END IF;
  IF NEW.status = 'shared' AND NEW.shared_at IS NULL THEN
    NEW.shared_at := now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER team_trips_straight BEFORE INSERT OR UPDATE ON public.team_trips FOR EACH ROW EXECUTE FUNCTION public.team_trip_kept_straight();

CREATE OR REPLACE FUNCTION public.team_trip_item_in_dates()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.team_trips t WHERE t.id = NEW.trip_id AND NEW.day BETWEEN t.starts_on AND t.ends_on) THEN
    RAISE EXCEPTION 'items_outside_dates';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER team_trip_items_dates BEFORE INSERT OR UPDATE ON public.team_trip_items FOR EACH ROW EXECUTE FUNCTION public.team_trip_item_in_dates();

CREATE OR REPLACE FUNCTION public.team_trip_player_in_team()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.team_trips t JOIN public.players p ON p.team_id = t.team_id WHERE t.id = NEW.trip_id AND p.id = NEW.player_id) THEN
    RAISE EXCEPTION 'player_not_in_team' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER team_trip_players_team BEFORE INSERT ON public.team_trip_players FOR EACH ROW EXECUTE FUNCTION public.team_trip_player_in_team();

ALTER TABLE public.team_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_trip_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_trip_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_trip_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_trip_replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_trip_counts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "team_trips_staff" ON public.team_trips FOR ALL TO authenticated USING (public.runs_team_trips(team_id)) WITH CHECK (public.runs_team_trips(team_id));
CREATE POLICY "team_trip_items_staff" ON public.team_trip_items FOR ALL TO authenticated USING (public.runs_trip(trip_id)) WITH CHECK (public.runs_trip(trip_id));
CREATE POLICY "team_trip_staff_staff" ON public.team_trip_staff FOR ALL TO authenticated USING (public.runs_trip(trip_id)) WITH CHECK (public.runs_trip(trip_id));
CREATE POLICY "team_trip_players_staff" ON public.team_trip_players FOR ALL TO authenticated USING (public.runs_trip(trip_id)) WITH CHECK (public.runs_trip(trip_id));

-- ---------------------------------------------------------------------------
-- 4. Reading
-- ---------------------------------------------------------------------------
-- A parent answers for a child. A player answers for themselves once they are 18.
CREATE OR REPLACE FUNCTION public.answers_for_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_players up JOIN public.players p ON p.id = up.player_id
    WHERE up.user_id = auth.uid() AND up.player_id = p_player
      AND (up.relationship IS DISTINCT FROM 'self' OR p.date_of_birth <= (current_date - interval '18 years')::date));
$$;

-- The teams the caller can plan a trip for, and the players they can put on it.
CREATE OR REPLACE FUNCTION public.trip_teams()
RETURNS TABLE (team_id uuid, team_name text, club_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.name, c.name FROM public.teams t LEFT JOIN public.clubs c ON c.id = t.club_id
  WHERE public.runs_team_trips(t.id) ORDER BY t.name, t.id;
$$;
CREATE OR REPLACE FUNCTION public.trip_squad(p_team uuid)
RETURNS TABLE (player_id uuid, player_name text, squad_number integer) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, p.squad_number FROM public.players p
  WHERE p.team_id = p_team AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive') AND public.runs_team_trips(p_team) ORDER BY p.squad_number, p.name;
$$;

CREATE OR REPLACE FUNCTION public.list_trips()
RETURNS TABLE (id uuid, team_id uuid, team_name text, name text, destination text, starts_on date, ends_on date, status text, runs boolean, waiting integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT t.id, bool_or(public.runs_team_trips(t.team_id)) AS runs
    FROM public.team_trips t
    WHERE EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = t.team_id AND ut.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.user_clubs uc JOIN public.teams tm ON tm.club_id = uc.club_id WHERE tm.id = t.team_id AND uc.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.user_academies ua ON ua.academy_id = s.academy_id WHERE s.team_id = t.team_id AND ua.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.team_trip_players tp JOIN public.user_players up ON up.player_id = tp.player_id WHERE tp.trip_id = t.id AND up.user_id = auth.uid())
    GROUP BY t.id
  )
  SELECT t.id, t.team_id, tm.name, t.name, t.destination, t.starts_on, t.ends_on, t.status, m.runs,
    (SELECT count(*)::integer FROM public.team_trip_players tp
     WHERE tp.trip_id = t.id AND NOT EXISTS (SELECT 1 FROM public.team_trip_replies r WHERE r.trip_id = tp.trip_id AND r.player_id = tp.player_id)
       AND (m.runs OR public.answers_for_player(tp.player_id)))
  FROM mine m JOIN public.team_trips t ON t.id = m.id JOIN public.teams tm ON tm.id = t.team_id
  WHERE m.runs OR (t.status <> 'draft' AND EXISTS (
    SELECT 1 FROM public.team_trip_players tp JOIN public.user_players up ON up.player_id = tp.player_id WHERE tp.trip_id = t.id AND up.user_id = auth.uid()))
  ORDER BY t.starts_on DESC, t.name;
$$;

/* One trip as the person asking may see it. people, counts and phone numbers of staff are there only for those who run it;
   a player's details only for those who look after players; own is what this person may see and answer for their family. */
CREATE OR REPLACE FUNCTION public.open_trip(p_trip uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_trip public.team_trips;
  v_team text;
  v_runs boolean;
  v_cares boolean;
  v_family boolean;
BEGIN
  SELECT * INTO v_trip FROM public.team_trips WHERE id = p_trip;
  v_runs := v_trip.id IS NOT NULL AND public.runs_team_trips(v_trip.team_id);
  v_family := v_trip.status <> 'draft' AND EXISTS (
    SELECT 1 FROM public.team_trip_players tp JOIN public.user_players up ON up.player_id = tp.player_id WHERE tp.trip_id = p_trip AND up.user_id = auth.uid());
  -- The same answer for a trip that isn't there and one that isn't theirs.
  IF NOT COALESCE(v_runs, false) AND NOT COALESCE(v_family, false) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  v_cares := v_runs AND public.cares_on_team_trips(v_trip.team_id);
  SELECT name INTO v_team FROM public.teams WHERE id = v_trip.team_id;

  RETURN jsonb_build_object(
    'id', v_trip.id, 'teamId', v_trip.team_id, 'teamName', v_team, 'name', v_trip.name, 'destination', v_trip.destination,
    'startsOn', v_trip.starts_on, 'endsOn', v_trip.ends_on, 'abroad', v_trip.abroad, 'replyBy', v_trip.reply_by,
    'stayName', v_trip.stay_name, 'stayAddress', v_trip.stay_address, 'stayPhone', v_trip.stay_phone,
    'officerName', v_trip.officer_name, 'officerPhone', v_trip.officer_phone,
    'homeContactName', v_trip.home_contact_name, 'homeContactPhone', v_trip.home_contact_phone,
    'kitList', v_trip.kit_list, 'info', v_trip.info, 'status', v_trip.status, 'runs', v_runs, 'cares', v_cares,
    'items', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'day', i.day, 'startsAt', to_char(i.starts_at, 'HH24:MI'),
        'endsAt', to_char(i.ends_at, 'HH24:MI'), 'kind', i.kind, 'title', i.title, 'place', i.place, 'detail', i.detail) ORDER BY i.day, i.starts_at, i.title), '[]'::jsonb)
      FROM public.team_trip_items i WHERE i.trip_id = p_trip),
    'staff', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'job', s.job, 'firstAider', s.first_aider,
        'phone', CASE WHEN v_runs THEN s.phone END) ORDER BY s.name), '[]'::jsonb)
      FROM public.team_trip_staff s WHERE s.trip_id = p_trip),
    'own', (SELECT COALESCE(jsonb_agg(jsonb_build_object('playerId', p.id, 'name', p.name, 'room', tp.room, 'going', r.going, 'mayAnswer', a.may, 'clearedAt', r.cleared_at,
        'reply', CASE WHEN a.may AND r.player_id IS NOT NULL THEN jsonb_build_object('treatmentOk', r.treatment_ok, 'contactOneName', r.contact_one_name, 'contactOnePhone', r.contact_one_phone,
          'contactTwoName', r.contact_two_name, 'contactTwoPhone', r.contact_two_phone, 'medical', r.medical, 'dietary', r.dietary, 'passportUntil', r.passport_until) END) ORDER BY p.name), '[]'::jsonb)
      FROM public.team_trip_players tp JOIN public.players p ON p.id = tp.player_id
      CROSS JOIN LATERAL (SELECT public.answers_for_player(p.id) AS may) a
      LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id
      WHERE tp.trip_id = p_trip AND v_trip.status <> 'draft' AND EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p.id AND up.user_id = auth.uid())),
    'people', CASE WHEN v_runs THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('playerId', p.id, 'name', p.name, 'squadNumber', p.squad_number, 'room', tp.room,
        'going', r.going, 'repliedBy', r.replied_by_name, 'repliedAt', r.replied_at,
        -- Whether a passport lasts the trip can be planned around without reading the reply.
        'passportOk', CASE WHEN r.passport_until IS NULL THEN NULL ELSE r.passport_until > v_trip.ends_on END,
        'details', CASE WHEN v_cares AND r.player_id IS NOT NULL AND r.cleared_at IS NULL THEN jsonb_build_object('treatmentOk', r.treatment_ok, 'contactOneName', r.contact_one_name,
          'contactOnePhone', r.contact_one_phone, 'contactTwoName', r.contact_two_name, 'contactTwoPhone', r.contact_two_phone,
          'medical', r.medical, 'dietary', r.dietary, 'passportUntil', r.passport_until) END) ORDER BY p.squad_number, p.name), '[]'::jsonb)
      FROM public.team_trip_players tp JOIN public.players p ON p.id = tp.player_id
      LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id WHERE tp.trip_id = p_trip) END,
    'counts', CASE WHEN v_runs THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label, 'at', c.counted_at, 'by', c.counted_by_name,
        'present', cardinality(c.present), 'expected', cardinality(c.expected),
        'missing', (SELECT COALESCE(jsonb_agg(x), '[]'::jsonb) FROM unnest(c.expected) x WHERE x <> ALL (c.present))) ORDER BY c.counted_at DESC), '[]'::jsonb)
      FROM public.team_trip_counts c WHERE c.trip_id = p_trip) END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Writing what the tables don't take directly
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.answer_trip(p_trip uuid, p_player uuid, p_going boolean, p_treatment_ok boolean DEFAULT NULL,
  p_contact_one_name text DEFAULT NULL, p_contact_one_phone text DEFAULT NULL, p_contact_two_name text DEFAULT NULL, p_contact_two_phone text DEFAULT NULL,
  p_medical text DEFAULT NULL, p_dietary text DEFAULT NULL, p_passport_until date DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_trip public.team_trips;
BEGIN
  SELECT t.* INTO v_trip FROM public.team_trips t JOIN public.team_trip_players tp ON tp.trip_id = t.id AND tp.player_id = p_player WHERE t.id = p_trip AND t.status <> 'draft';
  IF v_trip.id IS NULL OR NOT public.answers_for_player(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF v_trip.status = 'cancelled' THEN
    RAISE EXCEPTION 'trip_cancelled';
  END IF;
  -- Until the last day, because a phone number or a medicine can change while they are away.
  IF v_trip.ends_on < current_date THEN
    RAISE EXCEPTION 'trip_over';
  END IF;
  IF p_going AND (p_treatment_ok IS NULL OR btrim(COALESCE(p_contact_one_name, '')) = '' OR btrim(COALESCE(p_contact_one_phone, '')) = '') THEN
    RAISE EXCEPTION 'contact_needed';
  END IF;
  IF length(COALESCE(p_medical, '')) > 2000 OR length(COALESCE(p_dietary, '')) > 1000 OR length(COALESCE(p_contact_one_name, '') || COALESCE(p_contact_two_name, '')) > 240
    OR length(COALESCE(p_contact_one_phone, '') || COALESCE(p_contact_two_phone, '')) > 80 THEN
    RAISE EXCEPTION 'too_long';
  END IF;
  -- Not going keeps nothing about the child.
  INSERT INTO public.team_trip_replies AS r (trip_id, player_id, going, treatment_ok, contact_one_name, contact_one_phone, contact_two_name, contact_two_phone, medical, dietary, passport_until, replied_by, replied_by_name)
  VALUES (p_trip, p_player, p_going, CASE WHEN p_going THEN p_treatment_ok END,
    CASE WHEN p_going THEN btrim(p_contact_one_name) END, CASE WHEN p_going THEN btrim(p_contact_one_phone) END,
    CASE WHEN p_going THEN NULLIF(btrim(p_contact_two_name), '') END, CASE WHEN p_going THEN NULLIF(btrim(p_contact_two_phone), '') END,
    CASE WHEN p_going THEN NULLIF(btrim(p_medical), '') END, CASE WHEN p_going THEN NULLIF(btrim(p_dietary), '') END,
    CASE WHEN p_going AND v_trip.abroad THEN p_passport_until END, auth.uid(), public.my_name())
  ON CONFLICT (trip_id, player_id) DO UPDATE SET going = EXCLUDED.going, treatment_ok = EXCLUDED.treatment_ok, contact_one_name = EXCLUDED.contact_one_name,
    contact_one_phone = EXCLUDED.contact_one_phone, contact_two_name = EXCLUDED.contact_two_name, contact_two_phone = EXCLUDED.contact_two_phone,
    medical = EXCLUDED.medical, dietary = EXCLUDED.dietary, passport_until = EXCLUDED.passport_until, replied_by = EXCLUDED.replied_by,
    replied_by_name = EXCLUDED.replied_by_name, replied_at = now(), cleared_at = NULL;
END;
$$;

-- Everyone said to be going is expected, whatever the phone sent.
CREATE OR REPLACE FUNCTION public.count_heads(p_trip uuid, p_label text, p_present uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_expected uuid[];
BEGIN
  IF NOT public.runs_trip(p_trip) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(array_agg(r.player_id), '{}') INTO v_expected FROM public.team_trip_replies r WHERE r.trip_id = p_trip AND r.going;
  IF cardinality(v_expected) = 0 THEN
    RAISE EXCEPTION 'nobody_going';
  END IF;
  INSERT INTO public.team_trip_counts (trip_id, label, present, expected, counted_by_name)
  VALUES (p_trip, btrim(p_label), ARRAY(SELECT x FROM unnest(v_expected) x WHERE x = ANY (COALESCE(p_present, '{}'))), v_expected, public.my_name())
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- For send-push-notification alone: the families an alert about a trip goes to.
CREATE OR REPLACE FUNCTION public.trip_alert_people(p_trip uuid, p_waiting_only boolean)
RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT up.user_id FROM public.team_trips t JOIN public.team_trip_players tp ON tp.trip_id = t.id JOIN public.user_players up ON up.player_id = tp.player_id
  LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id
  WHERE t.id = p_trip AND t.status <> 'draft' AND (CASE WHEN p_waiting_only THEN r.player_id IS NULL ELSE r.going IS DISTINCT FROM false END);
$$;

CREATE OR REPLACE FUNCTION public.clear_finished_trips()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows integer;
BEGIN
  UPDATE public.team_trip_replies r SET treatment_ok = NULL, contact_one_name = NULL, contact_one_phone = NULL, contact_two_name = NULL, contact_two_phone = NULL,
    medical = NULL, dietary = NULL, passport_until = NULL, cleared_at = now()
  FROM public.team_trips t WHERE t.id = r.trip_id AND r.cleared_at IS NULL AND t.ends_on < current_date - 28;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
REVOKE ALL ON public.team_trips, public.team_trip_items, public.team_trip_staff, public.team_trip_players, public.team_trip_replies, public.team_trip_counts FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE,
  INSERT (team_id, name, destination, starts_on, ends_on, abroad, reply_by, stay_name, stay_address, stay_phone, officer_name, officer_phone, home_contact_name, home_contact_phone, kit_list, info),
  UPDATE (name, destination, starts_on, ends_on, abroad, reply_by, stay_name, stay_address, stay_phone, officer_name, officer_phone, home_contact_name, home_contact_phone, kit_list, info, status)
  ON public.team_trips TO authenticated;
GRANT SELECT, INSERT, DELETE, UPDATE (day, starts_at, ends_at, kind, title, place, detail) ON public.team_trip_items TO authenticated;
GRANT SELECT, INSERT, DELETE, UPDATE (name, job, phone, first_aider) ON public.team_trip_staff TO authenticated;
GRANT SELECT, INSERT, DELETE, UPDATE (room) ON public.team_trip_players TO authenticated;
GRANT ALL ON public.team_trips, public.team_trip_items, public.team_trip_staff, public.team_trip_players, public.team_trip_replies, public.team_trip_counts TO service_role;

DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['runs_team_trips(uuid)', 'cares_on_team_trips(uuid)', 'runs_trip(uuid)', 'answers_for_player(uuid)', 'list_trips()', 'trip_teams()', 'trip_squad(uuid)', 'open_trip(uuid)',
    'answer_trip(uuid, uuid, boolean, boolean, text, text, text, text, text, text, date)', 'count_heads(uuid, text, uuid[])']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['trip_alert_people(uuid, boolean)', 'clear_finished_trips()', 'team_trip_kept_straight()', 'team_trip_item_in_dates()', 'team_trip_player_in_team()']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', f);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-finished-trips', '37 3 * * *', 'SELECT public.clear_finished_trips()');
  END IF;
END;
$$;
