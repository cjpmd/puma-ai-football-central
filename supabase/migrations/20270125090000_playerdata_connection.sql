-- A club's own PlayerData account, connected to Origin: who signs in, which of its teams are which, who each athlete is, and the sessions waiting for a coach to check.
--
-- What is decided here, not on the screens:
--   * only a club administrator or chair turns it on, chooses who signs in, or ends it, and only while the club's tracker numbers are on;
--   * the people chosen must work for the club, and a sign-in stops being used the day they don't;
--   * a sign-in is kept sealed. The key is on the website's server, so what the database holds opens nothing by itself;
--   * staff say who each athlete is. Nobody is matched by name alone;
--   * a player without permission for a tracker has no numbers kept, not even while a session waits;
--   * nothing reaches a family from here. A checked session joins the others, and is shared the way they are.

-- ---------------------------------------------------------------------------
-- 1. Tables. Closed to everyone: the functions below are the only way in.
-- ---------------------------------------------------------------------------
CREATE TABLE public.tracker_connections (
  club_id uuid PRIMARY KEY REFERENCES public.clubs(id) ON DELETE CASCADE,
  agreed_by_name text NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  -- Sessions before this day are never asked for.
  starts_on date NOT NULL DEFAULT current_date
);
CREATE TABLE public.tracker_signins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.tracker_connections(club_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  place text NOT NULL CHECK (place IN ('first', 'backup')),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  sealed text CHECK (length(sealed) <= 8000),
  signed_in_at timestamptz,
  stopped_at timestamptz,
  -- Checked at the end, so that two people can change places.
  UNIQUE (club_id, place) DEFERRABLE INITIALLY DEFERRED,
  UNIQUE (club_id, user_id)
);
CREATE INDEX tracker_signins_user ON public.tracker_signins (user_id);
CREATE TABLE public.tracker_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id uuid NOT NULL REFERENCES public.tracker_connections(club_id) ON DELETE CASCADE,
  outside_id text NOT NULL CHECK (length(outside_id) BETWEEN 1 AND 100),
  outside_name text NOT NULL CHECK (length(outside_name) BETWEEN 1 AND 160),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  checked_at timestamptz,
  UNIQUE (club_id, outside_id)
);
CREATE INDEX tracker_links_team ON public.tracker_links (team_id);
CREATE TABLE public.tracker_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  outside_id text NOT NULL CHECK (length(outside_id) BETWEEN 1 AND 100),
  outside_name text NOT NULL CHECK (length(outside_name) BETWEEN 1 AND 160),
  -- Empty once checked means left out.
  player_id uuid REFERENCES public.players(id) ON DELETE CASCADE,
  checked boolean NOT NULL DEFAULT false,
  UNIQUE (team_id, outside_id),
  UNIQUE (team_id, player_id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX tracker_people_player ON public.tracker_people (player_id);
CREATE TABLE public.tracker_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  outside_id text NOT NULL CHECK (length(outside_id) BETWEEN 1 AND 100),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  is_match boolean NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  -- Athletes nobody has matched yet.
  unmatched integer NOT NULL DEFAULT 0,
  state text NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'kept', 'left_out')),
  UNIQUE (team_id, outside_id)
);
CREATE TABLE public.tracker_inbox_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inbox_id uuid NOT NULL REFERENCES public.tracker_inbox(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  distance_m numeric(7,1) CHECK (distance_m BETWEEN 0 AND 30000),
  high_speed_m numeric(7,1) CHECK (high_speed_m BETWEEN 0 AND 30000),
  sprint_m numeric(7,1) CHECK (sprint_m BETWEEN 0 AND 30000),
  sprints integer CHECK (sprints BETWEEN 0 AND 500),
  top_speed_kmh numeric(4,1) CHECK (top_speed_kmh BETWEEN 0 AND 45),
  problem text CHECK (problem IN ('permission', 'nothing', 'off', 'not_worn', 'battery', 'uploading', 'odd')),
  UNIQUE (inbox_id, player_id),
  -- A problem never comes with numbers, and a row without one says something.
  CONSTRAINT tracker_inbox_rows_either CHECK ((problem IS NULL) = (num_nonnulls(distance_m, high_speed_m, sprint_m, sprints, top_speed_kmh) > 0)),
  CONSTRAINT tracker_inbox_rows_add_up CHECK (COALESCE(high_speed_m, 0) <= COALESCE(distance_m, 30000) AND COALESCE(sprint_m, 0) <= COALESCE(distance_m, 30000))
);
CREATE INDEX tracker_inbox_rows_player ON public.tracker_inbox_rows (player_id);
CREATE TABLE public.tracker_connection_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  club_id uuid NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  what text NOT NULL CHECK (what IN ('connected', 'asked', 'signed_in', 'stopped', 'linked', 'ended_kept', 'ended_deleted')),
  by_name text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tracker_connection_log_club ON public.tracker_connection_log (club_id, at DESC);
-- Which sessions came straight from PlayerData, so ending the connection can take them with it.
ALTER TABLE public.tracker_sessions ADD COLUMN from_connection boolean NOT NULL DEFAULT false;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['tracker_connections', 'tracker_signins', 'tracker_links', 'tracker_people', 'tracker_inbox', 'tracker_inbox_rows', 'tracker_connection_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Who is asking
-- ---------------------------------------------------------------------------
-- Everyone who works for the club: with one of its teams, in an academy squad of its, or running it.
CREATE FUNCTION public.tracker_staff(p_club uuid)
RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT ut.user_id FROM public.user_teams ut JOIN public.teams t ON t.id = ut.team_id
  WHERE t.club_id = p_club AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'admin')
  UNION SELECT uc.user_id FROM public.user_clubs uc WHERE uc.club_id = p_club AND uc.role IN ('club_admin', 'club_chair')
  UNION SELECT ua.user_id FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id JOIN public.user_academies ua ON ua.academy_id = s.academy_id
  WHERE t.club_id = p_club AND ua.role IN ('head_of_academy', 'academy_admin', 'academy_coach', 'analyst') AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (ua.team_ids IS NULL OR s.team_id = ANY (ua.team_ids));
$$;
-- Somebody asked to sign in for the club, who still works there.
CREATE FUNCTION public.signs_in_tracker(p_club uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.tracker_signins s WHERE s.club_id = p_club AND s.user_id = auth.uid() AND (s.signed_in_at IS NOT NULL OR s.expires_at > now()))
    AND EXISTS (SELECT 1 FROM public.tracker_staff(p_club) w WHERE w.user_id = auth.uid());
$$;
CREATE FUNCTION public.tracker_numbers_on(p_club uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((SELECT m.numbers_on FROM public.club_media m WHERE m.club_id = p_club), false);
$$;

-- ---------------------------------------------------------------------------
-- 3. The club
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.open_tracker_connection(p_club uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_runs boolean := public.runs_club_media(p_club);
BEGIN
  IF NOT v_runs AND NOT public.signs_in_tracker(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'club', (SELECT c.name FROM public.clubs c WHERE c.id = p_club), 'runs', v_runs, 'signs', public.signs_in_tracker(p_club), 'me', auth.uid(), 'numbersOn', public.tracker_numbers_on(p_club),
    'signed', (SELECT jsonb_build_object('by', m.assessment_signed_by, 'on', m.assessment_signed_on) FROM public.club_media m WHERE m.club_id = p_club AND m.assessment_signed_on IS NOT NULL),
    'connection', (SELECT jsonb_build_object('since', c.connected_at, 'startsOn', c.starts_on, 'agreedBy', c.agreed_by_name, 'checkedAt', (SELECT max(l.checked_at) FROM public.tracker_links l WHERE l.club_id = p_club)) FROM public.tracker_connections c WHERE c.club_id = p_club),
    'signins', (SELECT COALESCE(jsonb_agg(jsonb_build_object('person', s.user_id, 'name', COALESCE(NULLIF(btrim(p.name), ''), 'Staff'), 'place', s.place, 'mine', s.user_id = auth.uid(), 'signedInAt', s.signed_in_at, 'expiresAt', s.expires_at,
        'state', CASE WHEN NOT EXISTS (SELECT 1 FROM public.tracker_staff(p_club) w WHERE w.user_id = s.user_id) THEN 'left' WHEN s.stopped_at IS NOT NULL THEN 'stopped' WHEN s.sealed IS NOT NULL THEN 'working' WHEN s.expires_at > now() THEN 'asked' ELSE 'expired' END)
        ORDER BY s.place DESC), '[]'::jsonb) FROM public.tracker_signins s LEFT JOIN public.profiles p ON p.id = s.user_id WHERE s.club_id = p_club),
    'links', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.outside_id, 'name', l.outside_name, 'team', l.team_id) ORDER BY l.outside_name), '[]'::jsonb) FROM public.tracker_links l WHERE l.club_id = p_club),
    'teams', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'seasonStart', t.season_start, 'matched', (SELECT count(*) FROM public.tracker_people x WHERE x.team_id = t.id AND x.checked AND x.player_id IS NOT NULL),
        'toMatch', (SELECT count(*) FROM public.tracker_people x WHERE x.team_id = t.id AND NOT x.checked)) ORDER BY t.name), '[]'::jsonb) FROM public.teams t WHERE t.club_id = p_club),
    'staff', CASE WHEN v_runs THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.user_id, 'name', COALESCE(NULLIF(btrim(p.name), ''), 'No name yet')) ORDER BY p.name), '[]'::jsonb) FROM public.tracker_staff(p_club) w LEFT JOIN public.profiles p ON p.id = w.user_id) ELSE '[]'::jsonb END,
    'log', CASE WHEN v_runs THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('what', x.what, 'by', x.by_name, 'at', x.at) ORDER BY x.at DESC, x.id DESC), '[]'::jsonb) FROM (SELECT * FROM public.tracker_connection_log g WHERE g.club_id = p_club ORDER BY g.at DESC, g.id DESC LIMIT 12) x) ELSE '[]'::jsonb END);
END;
$$;
-- The clubs somebody has been asked to sign in for.
CREATE FUNCTION public.my_tracker_signins()
RETURNS TABLE (club_id uuid, club_name text, waiting boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.club_id, c.name, s.sealed IS NULL OR s.stopped_at IS NOT NULL FROM public.tracker_signins s JOIN public.clubs c ON c.id = s.club_id
  WHERE s.user_id = auth.uid() AND public.signs_in_tracker(s.club_id) ORDER BY c.name;
$$;
-- Agrees for the club, and says who signs in. Asking somebody again gives them another seven days; anybody already working stays as they are.
CREATE FUNCTION public.ask_tracker_signins(p_club uuid, p_agrees boolean, p_first uuid, p_backup uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_new boolean;
BEGIN
  IF NOT public.runs_club_media(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT public.tracker_numbers_on(p_club) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  IF p_agrees IS NOT TRUE THEN RAISE EXCEPTION 'club_must_agree'; END IF;
  IF p_first IS NULL OR p_first = p_backup THEN RAISE EXCEPTION 'two_people'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(ARRAY[p_first, p_backup]) x WHERE x IS NOT NULL AND x NOT IN (SELECT w.user_id FROM public.tracker_staff(p_club) w)) THEN RAISE EXCEPTION 'not_club_staff'; END IF;
  INSERT INTO public.tracker_connections (club_id, agreed_by_name) VALUES (p_club, public.my_name()) ON CONFLICT (club_id) DO NOTHING;
  v_new := FOUND;
  DELETE FROM public.tracker_signins s WHERE s.club_id = p_club AND s.user_id IS DISTINCT FROM p_first AND s.user_id IS DISTINCT FROM p_backup;
  INSERT INTO public.tracker_signins (club_id, user_id, place) SELECT p_club, x.person, x.place FROM (VALUES (p_first, 'first'), (p_backup, 'backup')) x(person, place) WHERE x.person IS NOT NULL
  ON CONFLICT (club_id, user_id) DO UPDATE SET place = EXCLUDED.place, expires_at = EXCLUDED.expires_at;
  INSERT INTO public.tracker_connection_log (club_id, what, by_name) VALUES (p_club, CASE WHEN v_new THEN 'connected' ELSE 'asked' END, public.my_name());
END;
$$;
-- After PlayerData has signed them in. What is kept is sealed by the server, for this row alone.
CREATE FUNCTION public.my_tracker_signin(p_club uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id FROM public.tracker_signins s WHERE s.club_id = p_club AND s.user_id = auth.uid() AND public.signs_in_tracker(p_club) AND public.tracker_numbers_on(p_club);
$$;
CREATE FUNCTION public.keep_tracker_signin(p_signin uuid, p_sealed text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_club uuid := (SELECT s.club_id FROM public.tracker_signins s WHERE s.id = p_signin);
BEGIN
  IF p_signin IS DISTINCT FROM public.my_tracker_signin(v_club) OR v_club IS NULL OR COALESCE(p_sealed, '') = '' THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  UPDATE public.tracker_signins SET sealed = p_sealed, signed_in_at = now(), stopped_at = NULL WHERE id = p_signin;
  INSERT INTO public.tracker_connection_log (club_id, what, by_name) VALUES (v_club, 'signed_in', public.my_name());
END;
$$;
-- The sign-ins the server can try, in order: for whoever runs the connection, or staff who add numbers to a linked team.
CREATE FUNCTION public.tracker_signins_to_use(p_club uuid, p_team uuid DEFAULT NULL)
RETURNS TABLE (signin uuid, sealed text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.id, s.sealed FROM public.tracker_signins s
  WHERE s.club_id = p_club AND s.sealed IS NOT NULL AND s.stopped_at IS NULL AND public.tracker_numbers_on(p_club)
    AND s.user_id IN (SELECT w.user_id FROM public.tracker_staff(p_club) w)
    AND CASE WHEN p_team IS NULL THEN s.user_id = auth.uid() AND public.signs_in_tracker(p_club)
      ELSE public.adds_team_media(p_team) AND EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.club_id = p_club AND l.team_id = p_team) END
  ORDER BY s.place DESC;
$$;
-- PlayerData gives a new token each time one is used up. Only whoever holds the last one can replace it, so two at once can't undo each other. Empty means it was refused.
CREATE FUNCTION public.renew_tracker_signin(p_signin uuid, p_was text, p_sealed text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_signins;
BEGIN
  SELECT * INTO v FROM public.tracker_signins s WHERE s.id = p_signin FOR UPDATE;
  IF v.id IS NULL OR NOT (v.user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.club_id = v.club_id AND public.adds_team_media(l.team_id))) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF v.sealed IS DISTINCT FROM p_was THEN RETURN false; END IF;
  UPDATE public.tracker_signins SET sealed = COALESCE(p_sealed, sealed), stopped_at = CASE WHEN p_sealed IS NULL THEN now() END WHERE id = p_signin;
  IF p_sealed IS NULL THEN
    INSERT INTO public.tracker_connection_log (club_id, what, by_name) SELECT v.club_id, 'stopped', COALESCE((SELECT NULLIF(btrim(p.name), '') FROM public.profiles p WHERE p.id = v.user_id), 'Staff');
  END IF;
  RETURN true;
END;
$$;
CREATE FUNCTION public.save_tracker_links(p_club uuid, p_starts_on date, p_links jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.runs_club_media(p_club) AND NOT public.signs_in_tracker(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tracker_connections c WHERE c.club_id = p_club) THEN RAISE EXCEPTION 'not_connected'; END IF;
  IF p_starts_on > current_date + 1 OR p_starts_on < current_date - 400 THEN RAISE EXCEPTION 'wrong_day'; END IF;
  IF jsonb_typeof(p_links) IS DISTINCT FROM 'array' OR jsonb_array_length(p_links) > 200 THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_links) x LEFT JOIN public.teams t ON t.id = (x->>'team')::uuid AND t.club_id = p_club WHERE t.id IS NULL) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  UPDATE public.tracker_connections SET starts_on = p_starts_on WHERE club_id = p_club;
  DELETE FROM public.tracker_links l WHERE l.club_id = p_club AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_links) x WHERE x->>'id' = l.outside_id AND (x->>'team')::uuid = l.team_id);
  INSERT INTO public.tracker_links (club_id, outside_id, outside_name, team_id) SELECT p_club, x->>'id', left(btrim(x->>'name'), 160), (x->>'team')::uuid FROM jsonb_array_elements(p_links) x
  ON CONFLICT (club_id, outside_id) DO UPDATE SET outside_name = EXCLUDED.outside_name;
  -- What was waiting for a team no longer linked goes with the link, and so do its athletes' names.
  DELETE FROM public.tracker_inbox i USING public.teams t WHERE t.id = i.team_id AND t.club_id = p_club AND i.state = 'new' AND NOT EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.team_id = i.team_id);
  DELETE FROM public.tracker_people x USING public.teams t WHERE t.id = x.team_id AND t.club_id = p_club AND NOT EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.team_id = x.team_id);
  INSERT INTO public.tracker_connection_log (club_id, what, by_name) VALUES (p_club, 'linked', public.my_name());
END;
$$;
-- Both sign-ins, the links, the names and anything still waiting go at once. The numbers already checked stay or go, as the club says.
CREATE FUNCTION public.end_tracker_connection(p_club uuid, p_delete boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.runs_club_media(p_club) OR p_delete IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.tracker_connections WHERE club_id = p_club;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_connected'; END IF;
  DELETE FROM public.tracker_people x USING public.teams t WHERE t.id = x.team_id AND t.club_id = p_club;
  -- What was kept or left out is remembered, unless it is all going, so that connecting again doesn't count a session twice.
  DELETE FROM public.tracker_inbox i USING public.teams t WHERE t.id = i.team_id AND t.club_id = p_club AND (p_delete OR i.state = 'new');
  IF p_delete THEN DELETE FROM public.tracker_sessions s USING public.teams t WHERE t.id = s.team_id AND t.club_id = p_club AND s.from_connection; END IF;
  INSERT INTO public.tracker_connection_log (club_id, what, by_name) VALUES (p_club, CASE WHEN p_delete THEN 'ended_deleted' ELSE 'ended_kept' END, public.my_name());
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. A team: what the server asks PlayerData for, and what comes back
-- ---------------------------------------------------------------------------
-- Says whether it is time to look. Opening the page looks every quarter of an hour at most, and pressing the button every twenty seconds.
CREATE FUNCTION public.start_tracker_check(p_team uuid, p_pressed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_club uuid := (SELECT t.club_id FROM public.teams t WHERE t.id = p_team);
  v_due boolean;
BEGIN
  IF NOT public.adds_team_media(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT public.tracker_numbers_on(v_club) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  UPDATE public.tracker_links l SET checked_at = now() WHERE l.team_id = p_team AND l.club_id = v_club
    AND (l.checked_at IS NULL OR l.checked_at < now() - CASE WHEN p_pressed THEN interval '20 seconds' ELSE interval '15 minutes' END);
  v_due := FOUND;
  RETURN jsonb_build_object('due', v_due, 'club', v_club, 'startsOn', (SELECT c.starts_on FROM public.tracker_connections c WHERE c.club_id = v_club),
    'outside', (SELECT COALESCE(jsonb_agg(l.outside_id), '[]'::jsonb) FROM public.tracker_links l WHERE l.team_id = p_team AND l.club_id = v_club),
    -- Not asked for again: checked, left out, or waiting with nothing more to come.
    'finished', (SELECT COALESCE(jsonb_agg(i.outside_id ORDER BY i.outside_id), '[]'::jsonb) FROM public.tracker_inbox i WHERE i.team_id = p_team AND (i.state <> 'new'
      OR (i.starts_at < now() - interval '3 days' AND i.unmatched = 0 AND EXISTS (SELECT 1 FROM public.tracker_inbox_rows r WHERE r.inbox_id = i.id) AND NOT EXISTS (SELECT 1 FROM public.tracker_inbox_rows r WHERE r.inbox_id = i.id AND r.problem IN ('permission', 'uploading'))))),
    'here', (SELECT COALESCE(jsonb_agg(i.outside_id), '[]'::jsonb) FROM public.tracker_inbox i WHERE i.team_id = p_team AND i.state = 'new'));
END;
$$;
CREATE FUNCTION public.receive_tracker_people(p_team uuid, p_people jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.adds_team_media(p_team) OR NOT EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.team_id = p_team) OR jsonb_array_length(p_people) > 300 THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.tracker_people (team_id, outside_id, outside_name) SELECT DISTINCT ON (x->>'id') p_team, x->>'id', left(btrim(x->>'name'), 160) FROM jsonb_array_elements(p_people) x WHERE btrim(x->>'name') <> ''
  ON CONFLICT (team_id, outside_id) DO UPDATE SET outside_name = EXCLUDED.outside_name;
END;
$$;
CREATE FUNCTION public.receive_tracker_session(p_team uuid, p_session jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_inbox;
BEGIN
  IF NOT public.adds_team_media(p_team) OR NOT EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.team_id = p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(p_team)).numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  IF jsonb_typeof(p_session->'rows') IS DISTINCT FROM 'array' OR jsonb_array_length(p_session->'rows') > 100 THEN RAISE EXCEPTION 'no_rows'; END IF;
  INSERT INTO public.tracker_inbox (team_id, outside_id, title, is_match, starts_at, ends_at)
  VALUES (p_team, p_session->>'id', left(btrim(p_session->>'title'), 120), (p_session->>'match')::boolean, (p_session->>'startsAt')::timestamptz, (p_session->>'endsAt')::timestamptz)
  ON CONFLICT (team_id, outside_id) DO UPDATE SET title = EXCLUDED.title, is_match = EXCLUDED.is_match, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at WHERE tracker_inbox.state = 'new' RETURNING * INTO v;
  -- Checked or left out already.
  IF v.id IS NULL THEN RETURN; END IF;
  DELETE FROM public.tracker_inbox_rows r WHERE r.inbox_id = v.id;
  INSERT INTO public.tracker_inbox_rows (inbox_id, player_id, distance_m, high_speed_m, sprint_m, sprints, top_speed_kmh, problem)
  SELECT v.id, p.id, CASE WHEN ok.ok THEN (r->>'distance')::numeric END, CASE WHEN ok.ok THEN (r->>'highSpeed')::numeric END, CASE WHEN ok.ok THEN (r->>'sprintDistance')::numeric END, CASE WHEN ok.ok THEN (r->>'sprints')::integer END,
    CASE WHEN ok.ok THEN (r->>'topSpeed')::numeric END, CASE WHEN NOT ok.may THEN 'permission' ELSE r->>'problem' END
  FROM jsonb_array_elements(p_session->'rows') r
  JOIN public.tracker_people x ON x.team_id = p_team AND x.outside_id = r->>'athlete' AND x.checked JOIN public.players p ON p.id = x.player_id AND p.team_id = p_team
  CROSS JOIN LATERAL (SELECT COALESCE(public.may_wear_tracker(p.id), false) AS may) m CROSS JOIN LATERAL (SELECT m.may, m.may AND r->>'problem' IS NULL AS ok) ok;
  UPDATE public.tracker_inbox i SET unmatched = (SELECT count(*) FROM jsonb_array_elements(p_session->'rows') r WHERE NOT EXISTS (SELECT 1 FROM public.tracker_people x WHERE x.team_id = p_team AND x.outside_id = r->>'athlete' AND x.checked)) WHERE i.id = v.id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. A team: matching players and checking sessions
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.open_tracker_inbox(p_team uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_club uuid := (SELECT t.club_id FROM public.teams t WHERE t.id = p_team);
BEGIN
  IF NOT public.adds_team_media(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT public.tracker_numbers_on(v_club) OR NOT EXISTS (SELECT 1 FROM public.tracker_links l WHERE l.team_id = p_team AND l.club_id = v_club) THEN RETURN jsonb_build_object('linked', false, 'working', false, 'checkedAt', NULL, 'people', '[]'::jsonb, 'sessions', '[]'::jsonb); END IF;
  RETURN jsonb_build_object('linked', true,
    'working', EXISTS (SELECT 1 FROM public.tracker_signins s WHERE s.club_id = v_club AND s.sealed IS NOT NULL AND s.stopped_at IS NULL AND s.user_id IN (SELECT w.user_id FROM public.tracker_staff(v_club) w)),
    'checkedAt', (SELECT max(l.checked_at) FROM public.tracker_links l WHERE l.team_id = p_team),
    'people', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.outside_name, 'player', p.id, 'checked', x.checked AND (x.player_id IS NULL OR p.id IS NOT NULL)) ORDER BY x.outside_name, x.id), '[]'::jsonb)
      FROM public.tracker_people x LEFT JOIN public.players p ON p.id = x.player_id AND p.team_id = p_team WHERE x.team_id = p_team),
    'sessions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'title', i.title, 'match', i.is_match, 'startsAt', i.starts_at, 'endsAt', i.ends_at, 'day', (i.starts_at AT TIME ZONE 'Europe/London')::date, 'unmatched', i.unmatched,
        'rows', (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', r.player_id, 'problem', r.problem, 'distance', r.distance_m, 'highSpeed', r.high_speed_m, 'sprintDistance', r.sprint_m, 'sprints', r.sprints, 'topSpeed', r.top_speed_kmh)), '[]'::jsonb)
          FROM public.tracker_inbox_rows r JOIN public.players p ON p.id = r.player_id AND p.team_id = p_team WHERE r.inbox_id = i.id)) ORDER BY i.starts_at DESC), '[]'::jsonb)
      FROM public.tracker_inbox i WHERE i.team_id = p_team AND i.state = 'new'));
END;
$$;
CREATE FUNCTION public.save_tracker_people(p_team uuid, p_people jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.adds_team_media(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_people) r LEFT JOIN public.players p ON p.id = (r->>'player')::uuid AND p.team_id = p_team WHERE r->>'player' IS NOT NULL AND p.id IS NULL) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM public.tracker_people x LEFT JOIN jsonb_array_elements(p_people) r ON (r->>'id')::uuid = x.id WHERE x.team_id = p_team
    GROUP BY CASE WHEN r IS NULL THEN x.player_id ELSE (r->>'player')::uuid END HAVING count(*) > 1 AND CASE WHEN r IS NULL THEN x.player_id ELSE (r->>'player')::uuid END IS NOT NULL) THEN RAISE EXCEPTION 'player_twice'; END IF;
  UPDATE public.tracker_people x SET player_id = (r->>'player')::uuid, checked = true FROM jsonb_array_elements(p_people) r WHERE x.id = (r->>'id')::uuid AND x.team_id = p_team;
  -- Numbers already waiting under an old match go, and the next look brings them back under the right one.
  DELETE FROM public.tracker_inbox_rows w USING public.tracker_inbox i WHERE i.id = w.inbox_id AND i.team_id = p_team;
  UPDATE public.tracker_links l SET checked_at = NULL WHERE l.team_id = p_team;
END;
$$;
-- A checked session joins the numbers staff already have. Families still see nothing until somebody shares it.
CREATE FUNCTION public.keep_tracker_session(p_session uuid, p_event uuid, p_label text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_inbox;
  v_id uuid;
BEGIN
  SELECT * INTO v FROM public.tracker_inbox i WHERE i.id = p_session FOR UPDATE;
  IF v.id IS NULL OR NOT public.adds_team_media(v.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(v.team_id)).numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  IF v.state <> 'new' THEN RAISE EXCEPTION 'already_imported'; END IF;
  IF p_event IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND e.team_id = v.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  BEGIN
    INSERT INTO public.tracker_sessions (team_id, event_id, day, label, supplier, imported_by_name, from_connection)
    VALUES (v.team_id, p_event, (v.starts_at AT TIME ZONE 'Europe/London')::date, btrim(p_label), 'playerdata', public.my_name(), true) RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'already_imported';
  END;
  -- Permission is asked again now: it can have been taken back while the session waited. Minutes are Origin's own, from the match.
  INSERT INTO public.tracker_numbers (session_id, player_id, minutes, distance_m, high_speed_m, sprint_m, sprints, top_speed_kmh)
  SELECT v_id, p.id, (SELECT NULLIF(LEAST(sum(s.minutes_played), 300), 0) FROM public.event_player_stats s WHERE s.event_id = p_event AND s.player_id = p.id), r.distance_m, r.high_speed_m, r.sprint_m, r.sprints, r.top_speed_kmh
  FROM public.tracker_inbox_rows r JOIN public.players p ON p.id = r.player_id AND p.team_id = v.team_id WHERE r.inbox_id = v.id AND r.problem IS NULL AND COALESCE(public.may_wear_tracker(p.id), false);
  IF NOT FOUND THEN RAISE EXCEPTION 'no_rows'; END IF;
  DELETE FROM public.tracker_inbox_rows r WHERE r.inbox_id = v.id;
  UPDATE public.tracker_inbox SET state = 'kept' WHERE id = v.id;
  RETURN v_id;
END;
$$;
CREATE FUNCTION public.leave_tracker_session(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.tracker_inbox i SET state = 'left_out' WHERE i.id = p_session AND i.state = 'new' AND public.adds_team_media(i.team_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.tracker_inbox_rows r WHERE r.inbox_id = p_session;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. A family's no, and tidying up
-- ---------------------------------------------------------------------------
-- A no to trackers deletes what is waiting as well as what was kept, and the match between the two names.
CREATE FUNCTION public.forget_tracker_player()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.tracker_inbox_rows r WHERE r.player_id = NEW.player_id;
  DELETE FROM public.tracker_people x WHERE x.player_id = NEW.player_id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER player_permissions_forget_tracker AFTER INSERT OR UPDATE ON public.player_permissions FOR EACH ROW WHEN (NEW.kind = 'tracker' AND NOT NEW.agrees) EXECUTE FUNCTION public.forget_tracker_player();
-- As before, and: a session nobody has checked goes after 60 days, and the record of the connection after two years.
CREATE OR REPLACE FUNCTION public.clear_old_media()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.match_videos WHERE keep_until < current_date;
  DELETE FROM public.tracker_sessions WHERE day < make_date(extract(year FROM current_date - interval '6 months')::integer - 1, 7, 1);
  DELETE FROM public.team_media_opened WHERE day < current_date - 365;
  DELETE FROM public.tracker_inbox_rows r USING public.tracker_inbox i WHERE i.id = r.inbox_id AND i.starts_at < now() - interval '60 days';
  UPDATE public.tracker_inbox SET state = 'left_out' WHERE state = 'new' AND starts_at < now() - interval '60 days';
  DELETE FROM public.tracker_inbox WHERE starts_at < now() - interval '500 days';
  DELETE FROM public.tracker_connection_log WHERE at < now() - interval '2 years';
$$;

DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['tracker_staff(uuid)', 'signs_in_tracker(uuid)', 'tracker_numbers_on(uuid)', 'forget_tracker_player()', 'clear_old_media()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['open_tracker_connection(uuid)', 'my_tracker_signins()', 'ask_tracker_signins(uuid, boolean, uuid, uuid)', 'my_tracker_signin(uuid)', 'keep_tracker_signin(uuid, text)', 'tracker_signins_to_use(uuid, uuid)',
    'renew_tracker_signin(uuid, text, text)', 'save_tracker_links(uuid, date, jsonb)', 'end_tracker_connection(uuid, boolean)', 'start_tracker_check(uuid, boolean)', 'receive_tracker_people(uuid, jsonb)', 'receive_tracker_session(uuid, jsonb)',
    'open_tracker_inbox(uuid)', 'save_tracker_people(uuid, jsonb)', 'keep_tracker_session(uuid, uuid, text)', 'leave_tracker_session(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;
