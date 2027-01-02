-- What the performance screens need: how each player covered their distance, their pace through a match, heat maps, the question a coach asks, and a family's answer.
--
-- What is decided here, not on the screens:
--   * a heat map is kept only while the club has switched them on, and only for a player with a yes to trackers and a second yes to heat maps;
--   * it is how long a player spent in each square of the pitch. No trail, no times and no place off the pitch is ever stored;
--   * either no, or the club switching them off, deletes what is held;
--   * a family sees its own player only, once the session is shared, and only what the team manager lets families see.

-- ---------------------------------------------------------------------------
-- 1. Tables. Closed to everyone: the functions below are the only way in.
-- ---------------------------------------------------------------------------
ALTER TABLE public.club_media ADD COLUMN positions_on boolean NOT NULL DEFAULT false, ADD COLUMN positions_by_name text, ADD COLUMN positions_at timestamptz;
ALTER TABLE public.club_media ADD CONSTRAINT club_media_positions CHECK (NOT positions_on OR numbers_on);
ALTER TABLE public.team_sharing ADD COLUMN positions boolean NOT NULL DEFAULT false;
ALTER TABLE public.player_permissions DROP CONSTRAINT player_permissions_kind_check;
ALTER TABLE public.player_permissions ADD CONSTRAINT player_permissions_kind_check CHECK (kind IN ('filming', 'tracker', 'position', 'outside', 'photos'));

ALTER TABLE public.tracker_sessions
  -- Matches are compared with matches, and training with training. Empty when nobody has said.
  ADD COLUMN is_match boolean,
  ADD COLUMN outside_id text CHECK (length(outside_id) <= 100),
  -- The detail comes from PlayerData after a coach has checked the session. Empty for a file.
  ADD COLUMN detail_state text CHECK (detail_state IN ('wanted', 'done')),
  ADD COLUMN detail_tried_at timestamptz,
  ADD COLUMN ground_state text CHECK (ground_state IN ('here', 'waiting', 'no_pitch', 'none')),
  -- The ten-minute spells each player's pace is given in: which half, and how long.
  ADD COLUMN spells jsonb NOT NULL DEFAULT '[]'::jsonb;
UPDATE public.tracker_sessions s SET is_match = e.event_type IN ('match', 'fixture', 'friendly') FROM public.events e WHERE e.id = s.event_id;

CREATE TABLE public.tracker_detail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  player_id uuid NOT NULL,
  -- Metres walking, jogging, running, at high speed and sprinting.
  bands numeric(7,1)[] CHECK (cardinality(bands) = 5 AND 0 <= ALL (bands) AND 30000 >= ALL (bands)),
  -- Metres in each of the session's spells.
  pace numeric(7,1)[] CHECK (cardinality(pace) <= 24 AND 0 <= ALL (pace) AND 6000 >= ALL (pace)),
  UNIQUE (session_id, player_id),
  FOREIGN KEY (session_id, player_id) REFERENCES public.tracker_numbers(session_id, player_id) ON DELETE CASCADE
);
CREATE INDEX tracker_detail_player ON public.tracker_detail (player_id);
-- Seconds in each square, 16 across and 24 up, for one half, as if the team always attacked up the page.
CREATE TABLE public.tracker_ground (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  player_id uuid NOT NULL,
  part smallint NOT NULL CHECK (part BETWEEN 1 AND 6),
  squares smallint[] NOT NULL CHECK (cardinality(squares) = 384 AND 0 <= ALL (squares)),
  UNIQUE (session_id, player_id, part),
  FOREIGN KEY (session_id, player_id) REFERENCES public.tracker_numbers(session_id, player_id) ON DELETE CASCADE
);
CREATE INDEX tracker_ground_player ON public.tracker_ground (player_id);
-- How far apart two players were on average, over the seconds both were on the pitch.
CREATE TABLE public.tracker_pairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  one uuid NOT NULL,
  two uuid NOT NULL CHECK (one < two),
  part smallint NOT NULL CHECK (part BETWEEN 1 AND 6),
  seconds integer NOT NULL CHECK (seconds BETWEEN 1 AND 10000),
  apart_m numeric(5,1) NOT NULL CHECK (apart_m BETWEEN 0 AND 200),
  UNIQUE (session_id, one, two, part),
  FOREIGN KEY (session_id, one) REFERENCES public.tracker_numbers(session_id, player_id) ON DELETE CASCADE,
  FOREIGN KEY (session_id, two) REFERENCES public.tracker_numbers(session_id, player_id) ON DELETE CASCADE
);
CREATE INDEX tracker_pairs_one ON public.tracker_pairs (one);
CREATE INDEX tracker_pairs_two ON public.tracker_pairs (two);
-- One question from a coach about one session, and the answer. Everyone linked to the player reads both.
CREATE TABLE public.tracker_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  player_id uuid NOT NULL,
  question text NOT NULL CHECK (length(btrim(question)) BETWEEN 1 AND 300),
  asked_by_name text NOT NULL,
  asked_at timestamptz NOT NULL DEFAULT now(),
  answer text CHECK (length(btrim(answer)) BETWEEN 1 AND 1000),
  answered_by_name text,
  answered_at timestamptz,
  UNIQUE (session_id, player_id),
  FOREIGN KEY (session_id, player_id) REFERENCES public.tracker_numbers(session_id, player_id) ON DELETE CASCADE
);
CREATE INDEX tracker_questions_player ON public.tracker_questions (player_id);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['tracker_detail', 'tracker_ground', 'tracker_pairs', 'tracker_questions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Permission, and the club's switch
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.permission_state(p_player uuid, p_kind text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH answers AS (
    SELECT a.agrees, a.child_asked, up.relationship FROM public.player_permissions a
    JOIN public.user_players up ON up.player_id = a.player_id AND up.user_id = a.user_id WHERE a.player_id = p_player AND a.kind = p_kind
  )
  SELECT CASE
    -- An adult answers alone, whatever a parent said before or since.
    WHEN EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND p.date_of_birth <= (current_date - interval '18 years')::date)
      THEN COALESCE((SELECT CASE bool_and(agrees) WHEN true THEN 'yes' WHEN false THEN 'no' END FROM answers WHERE relationship = 'self'), 'waiting')
    WHEN EXISTS (SELECT 1 FROM answers WHERE NOT agrees) THEN 'no'
    WHEN EXISTS (SELECT 1 FROM answers WHERE relationship IS DISTINCT FROM 'self' AND child_asked) THEN 'yes'
    WHEN p_kind IN ('tracker', 'position') AND EXISTS (SELECT 1 FROM public.demo_tracker_yes d WHERE d.player_id = p_player) THEN 'yes'
    ELSE 'waiting' END;
$$;
CREATE FUNCTION public.may_show_position(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE((SELECT public.may_wear_tracker(p.id) AND public.permission_state(p.id, 'position') = 'yes' AND m.numbers_on AND m.positions_on
    FROM public.players p JOIN public.teams t ON t.id = p.team_id JOIN public.club_media m ON m.club_id = t.club_id WHERE p.id = p_player), false);
$$;
CREATE FUNCTION public.forget_player_ground()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.tracker_ground g WHERE g.player_id = NEW.player_id;
  DELETE FROM public.tracker_pairs x WHERE x.one = NEW.player_id OR x.two = NEW.player_id;
  RETURN NULL;
END;
$$;
CREATE TRIGGER player_permissions_forget_ground AFTER INSERT OR UPDATE ON public.player_permissions FOR EACH ROW WHEN (NEW.kind IN ('tracker', 'position') AND NOT NEW.agrees) EXECUTE FUNCTION public.forget_player_ground();
CREATE OR REPLACE FUNCTION public.joining_permissions(p_player uuid)
RETURNS TABLE (n integer, kind text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT k.n, k.kind FROM public.players p JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.club_media m ON m.club_id = t.club_id
  CROSS JOIN (VALUES (1, 'photos'), (2, 'filming'), (3, 'outside'), (4, 'tracker'), (5, 'position')) k(n, kind)
  WHERE p.id = p_player AND CASE k.kind WHEN 'photos' THEN true WHEN 'tracker' THEN COALESCE(m.numbers_on, false) WHEN 'position' THEN COALESCE(m.numbers_on AND m.positions_on, false) ELSE COALESCE(m.video_on, false) END;
$$;

CREATE OR REPLACE FUNCTION public.open_club_media(p_club uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.runs_club_media(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_build_object('nation', c.nation, 'videoOn', COALESCE(m.video_on, false), 'numbersOn', COALESCE(m.numbers_on, false), 'fullMatchesOk', COALESCE(m.full_matches_ok, false), 'positionsOn', COALESCE(m.positions_on, false),
      'signedOn', m.assessment_signed_on, 'signedBy', m.assessment_signed_by)
    FROM public.clubs c LEFT JOIN public.club_media m ON m.club_id = c.id WHERE c.id = p_club);
END;
$$;
DROP FUNCTION public.save_club_media(uuid, text, boolean, boolean, boolean, date, text);
-- Leaving out the heat maps switch leaves it as it is, for a page or an app from before it.
CREATE FUNCTION public.save_club_media(p_club uuid, p_nation text, p_video boolean, p_numbers boolean, p_full_matches boolean, p_signed_on date, p_signed_by text, p_positions boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_was boolean := COALESCE((SELECT m.positions_on FROM public.club_media m WHERE m.club_id = p_club), false);
  v_on boolean := p_numbers AND COALESCE(p_positions, v_was);
BEGIN
  IF NOT public.runs_club_media(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_signed_on > current_date THEN RAISE EXCEPTION 'signed_later'; END IF;
  UPDATE public.clubs SET nation = p_nation WHERE id = p_club;
  INSERT INTO public.club_media (club_id, video_on, numbers_on, full_matches_ok, assessment_signed_on, assessment_signed_by, updated_by_name, updated_at, positions_on, positions_by_name, positions_at)
  VALUES (p_club, p_video, p_numbers, p_full_matches, p_signed_on, NULLIF(btrim(p_signed_by), ''), public.my_name(), now(), v_on, CASE WHEN v_on THEN public.my_name() END, CASE WHEN v_on THEN now() END)
  ON CONFLICT (club_id) DO UPDATE SET video_on = EXCLUDED.video_on, numbers_on = EXCLUDED.numbers_on, full_matches_ok = EXCLUDED.full_matches_ok, assessment_signed_on = EXCLUDED.assessment_signed_on,
    assessment_signed_by = EXCLUDED.assessment_signed_by, updated_by_name = EXCLUDED.updated_by_name, updated_at = now(), positions_on = EXCLUDED.positions_on,
    positions_by_name = CASE WHEN v_was AND v_on THEN club_media.positions_by_name ELSE EXCLUDED.positions_by_name END, positions_at = CASE WHEN v_was AND v_on THEN club_media.positions_at ELSE EXCLUDED.positions_at END;
  IF v_was AND NOT v_on THEN
    DELETE FROM public.tracker_ground g USING public.tracker_sessions s, public.teams t WHERE s.id = g.session_id AND t.id = s.team_id AND t.club_id = p_club;
    DELETE FROM public.tracker_pairs x USING public.tracker_sessions s, public.teams t WHERE s.id = x.session_id AND t.id = s.team_id AND t.club_id = p_club;
    UPDATE public.tracker_sessions s SET ground_state = NULL FROM public.teams t WHERE t.id = s.team_id AND t.club_id = p_club;
  END IF;
END;
$$;
DROP FUNCTION public.save_team_sharing(uuid, text, boolean, boolean, boolean, boolean, boolean, boolean);
CREATE FUNCTION public.save_team_sharing(p_team uuid, p_who text, p_distance boolean, p_sprints boolean, p_speed boolean, p_clips boolean, p_full_matches boolean, p_under_eights boolean, p_positions boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.manages_team_sharing(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.team_sharing (team_id, who_shares, distance, sprints, speed, clips, full_matches, under_eights, updated_by_name, updated_at, positions)
  VALUES (p_team, p_who, p_distance, p_sprints, p_speed, p_clips, p_full_matches, p_under_eights, public.my_name(), now(), COALESCE(p_positions, false))
  ON CONFLICT (team_id) DO UPDATE SET who_shares = EXCLUDED.who_shares, distance = EXCLUDED.distance, sprints = EXCLUDED.sprints, speed = EXCLUDED.speed, clips = EXCLUDED.clips,
    full_matches = EXCLUDED.full_matches, under_eights = EXCLUDED.under_eights, updated_by_name = EXCLUDED.updated_by_name, updated_at = now(), positions = COALESCE(p_positions, team_sharing.positions);
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Bringing a session's detail in, once a coach has checked it
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.keep_tracker_session(p_session uuid, p_event uuid, p_label text)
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
    INSERT INTO public.tracker_sessions (team_id, event_id, day, label, supplier, imported_by_name, from_connection, is_match, outside_id, detail_state)
    VALUES (v.team_id, p_event, (v.starts_at AT TIME ZONE 'Europe/London')::date, btrim(p_label), 'playerdata', public.my_name(), true, v.is_match, v.outside_id, 'wanted') RETURNING id INTO v_id;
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
CREATE OR REPLACE FUNCTION public.import_tracker(p_team uuid, p_event uuid, p_day date, p_label text, p_supplier text, p_rows jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.adds_team_media(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(p_team)).numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  IF p_day > current_date OR p_day < current_date - 400 THEN RAISE EXCEPTION 'wrong_day'; END IF;
  IF p_event IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND e.team_id = p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'no_rows'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_rows) r LEFT JOIN public.players p ON p.id = (r->>'player')::uuid AND p.team_id = p_team WHERE p.id IS NULL OR NOT COALESCE(public.may_wear_tracker(p.id), false)) THEN
    RAISE EXCEPTION 'no_permission';
  END IF;
  BEGIN
    INSERT INTO public.tracker_sessions (team_id, event_id, day, label, supplier, imported_by_name, is_match) VALUES (p_team, p_event, p_day, btrim(p_label), p_supplier, public.my_name(), (SELECT e.event_type IN ('match', 'fixture', 'friendly') FROM public.events e WHERE e.id = p_event)) RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'already_imported';
  END;
  INSERT INTO public.tracker_numbers (session_id, player_id, minutes, distance_m, high_speed_m, sprint_m, sprints, top_speed_kmh)
  SELECT v_id, (r->>'player')::uuid, (r->>'minutes')::numeric, (r->>'distance')::numeric, (r->>'highSpeed')::numeric, (r->>'sprintDistance')::numeric, (r->>'sprints')::integer, (r->>'topSpeed')::numeric FROM jsonb_array_elements(p_rows) r;
  INSERT INTO public.tracker_names (team_id, supplier, outside_name, player_id)
  SELECT p_team, p_supplier, r->>'name', (r->>'player')::uuid FROM jsonb_array_elements(p_rows) r WHERE COALESCE(r->>'name', '') <> ''
  ON CONFLICT (team_id, supplier, outside_name) DO UPDATE SET player_id = EXCLUDED.player_id;
  RETURN v_id;
END;
$$;
-- What the server may ask PlayerData for, or nothing when it isn't time. `p_again` asks even when the session is finished, for a club or family that has said yes since.
CREATE FUNCTION public.start_tracker_detail(p_session uuid, p_again boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_sessions;
BEGIN
  SELECT * INTO v FROM public.tracker_sessions s WHERE s.id = p_session;
  IF v.id IS NULL OR NOT public.adds_team_media(v.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(v.team_id)).numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  UPDATE public.tracker_sessions s SET detail_tried_at = now() WHERE s.id = p_session AND s.outside_id IS NOT NULL AND (s.detail_state = 'wanted' OR p_again) AND (s.detail_tried_at IS NULL OR s.detail_tried_at < now() - interval '15 seconds');
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN (SELECT jsonb_build_object('club', t.club_id, 'team', v.team_id, 'outside', v.outside_id, 'match', COALESCE(v.is_match, false), 'positions', COALESCE(m.positions_on, false),
    'people', (SELECT COALESCE(jsonb_agg(jsonb_build_object('athlete', x.outside_id, 'player', n.player_id, 'position', public.may_show_position(n.player_id))), '[]'::jsonb)
      FROM public.tracker_numbers n JOIN public.tracker_people x ON x.player_id = n.player_id AND x.team_id = v.team_id AND x.checked WHERE n.session_id = p_session AND public.may_wear_tracker(n.player_id)))
    FROM public.teams t LEFT JOIN public.club_media m ON m.club_id = t.club_id WHERE t.id = v.team_id);
END;
$$;
-- Permission is asked again for every row, and anybody who isn't in the session is left out.
CREATE FUNCTION public.save_tracker_detail(p_session uuid, p_detail jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_sessions;
BEGIN
  SELECT * INTO v FROM public.tracker_sessions s WHERE s.id = p_session FOR UPDATE;
  IF v.id IS NULL OR v.outside_id IS NULL OR NOT public.adds_team_media(v.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(v.team_id)).numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  IF jsonb_typeof(p_detail->'people') = 'array' THEN
    IF jsonb_array_length(p_detail->'people') > 100 OR jsonb_array_length(p_detail->'spells') > 24 THEN RAISE EXCEPTION 'no_rows'; END IF;
    DELETE FROM public.tracker_detail d WHERE d.session_id = p_session;
    INSERT INTO public.tracker_detail (session_id, player_id, bands, pace)
    SELECT p_session, n.player_id, (SELECT array_agg(b::numeric ORDER BY o) FROM jsonb_array_elements_text(NULLIF(r->'bands', 'null')) WITH ORDINALITY q(b, o)), (SELECT array_agg(b::numeric ORDER BY o) FROM jsonb_array_elements_text(NULLIF(r->'pace', 'null')) WITH ORDINALITY q(b, o))
    FROM jsonb_array_elements(p_detail->'people') r JOIN public.tracker_numbers n ON n.session_id = p_session AND n.player_id = (r->>'player')::uuid WHERE public.may_wear_tracker(n.player_id);
    -- Minutes are Origin's own where the match has them. PlayerData's are used only where it doesn't.
    UPDATE public.tracker_numbers n SET minutes = (r->>'minutes')::numeric FROM jsonb_array_elements(p_detail->'people') r
    WHERE n.session_id = p_session AND n.player_id = (r->>'player')::uuid AND n.minutes IS NULL AND (r->>'minutes')::numeric BETWEEN 1 AND 300;
    UPDATE public.tracker_sessions SET spells = (SELECT COALESCE(jsonb_agg(jsonb_build_object('part', (x->>'part')::integer, 'minutes', (x->>'minutes')::numeric) ORDER BY o), '[]'::jsonb) FROM jsonb_array_elements(p_detail->'spells') WITH ORDINALITY q(x, o)) WHERE id = p_session;
  END IF;
  IF jsonb_typeof(p_detail->'ground') = 'array' THEN
    IF jsonb_array_length(p_detail->'ground') > 400 OR jsonb_array_length(p_detail->'pairs') > 10000 THEN RAISE EXCEPTION 'no_rows'; END IF;
    DELETE FROM public.tracker_ground g WHERE g.session_id = p_session;
    DELETE FROM public.tracker_pairs x WHERE x.session_id = p_session;
    INSERT INTO public.tracker_ground (session_id, player_id, part, squares)
    SELECT p_session, n.player_id, (r->>'part')::smallint, (SELECT array_agg(s::smallint ORDER BY o) FROM jsonb_array_elements_text(r->'squares') WITH ORDINALITY q(s, o))
    FROM jsonb_array_elements(p_detail->'ground') r JOIN public.tracker_numbers n ON n.session_id = p_session AND n.player_id = (r->>'player')::uuid WHERE public.may_show_position(n.player_id);
    INSERT INTO public.tracker_pairs (session_id, one, two, part, seconds, apart_m)
    SELECT p_session, LEAST(a.player_id, b.player_id), GREATEST(a.player_id, b.player_id), a.part, (r->>'seconds')::integer, (r->>'apart')::numeric
    FROM jsonb_array_elements(p_detail->'pairs') r JOIN public.tracker_ground a ON a.session_id = p_session AND a.player_id = (r->>'one')::uuid AND a.part = (r->>'part')::smallint
      JOIN public.tracker_ground b ON b.session_id = p_session AND b.player_id = (r->>'two')::uuid AND b.part = a.part AND b.player_id <> a.player_id;
  END IF;
  UPDATE public.tracker_sessions SET ground_state = COALESCE(p_detail->>'state', ground_state), detail_state = CASE WHEN (p_detail->>'done')::boolean THEN 'done' ELSE detail_state END WHERE id = p_session;
END;
$$;
-- Which way a team attacked is worked out from the kick-off. When that is wrong, a coach turns the half round.
CREATE FUNCTION public.turn_tracker_part(p_session uuid, p_part integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tracker_sessions s WHERE s.id = p_session AND public.adds_team_media(s.team_id)) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  UPDATE public.tracker_ground g SET squares = (SELECT array_agg(s ORDER BY o DESC) FROM unnest(g.squares) WITH ORDINALITY q(s, o)) WHERE g.session_id = p_session AND g.part = p_part;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Staff: one session in full
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.open_tracker_report(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v public.tracker_sessions;
  v_club public.club_media;
BEGIN
  SELECT * INTO v FROM public.tracker_sessions s WHERE s.id = p_session;
  IF v.id IS NULL OR NOT public.sees_team_media(v.team_id) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  v_club := public.team_media_club(v.team_id);
  IF NOT COALESCE(v_club.numbers_on, false) THEN RAISE EXCEPTION 'numbers_off'; END IF;
  RETURN jsonb_build_object('id', v.id, 'team', v.team_id, 'match', COALESCE(v.is_match, false), 'spells', v.spells, 'fromPlayerData', v.outside_id IS NOT NULL, 'wanted', COALESCE(v.detail_state = 'wanted', false),
    'ground', COALESCE(v.ground_state, 'none'), 'positionsOn', COALESCE(v_club.positions_on, false),
    'event', (SELECT jsonb_build_object('opponent', e.opponent, 'scored', e.scores->>'team_1', 'conceded', e.scores->>'opponent_1', 'two', e.scores ? 'team_2') FROM public.events e WHERE e.id = v.event_id),
    'players', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'bands', d.bands, 'pace', d.pace, 'mayPosition', public.may_show_position(p.id),
        'position', (SELECT k.position FROM public.event_player_stats k WHERE k.event_id = v.event_id AND k.player_id = p.id AND k.position IS NOT NULL AND k.position NOT ILIKE 'sub%' ORDER BY k.minutes_played DESC, k.period_number LIMIT 1))), '[]'::jsonb)
      FROM public.tracker_numbers n JOIN public.players p ON p.id = n.player_id AND p.team_id = v.team_id LEFT JOIN public.tracker_detail d ON d.session_id = n.session_id AND d.player_id = n.player_id WHERE n.session_id = v.id),
    'squares', CASE WHEN v_club.positions_on THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', g.player_id, 'part', g.part, 'squares', g.squares) ORDER BY g.part), '[]'::jsonb)
      FROM public.tracker_ground g JOIN public.players p ON p.id = g.player_id AND p.team_id = v.team_id WHERE g.session_id = v.id) ELSE '[]'::jsonb END,
    'pairs', CASE WHEN v_club.positions_on THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('one', x.one, 'two', x.two, 'part', x.part, 'seconds', x.seconds, 'apart', x.apart_m)), '[]'::jsonb) FROM public.tracker_pairs x WHERE x.session_id = v.id) ELSE '[]'::jsonb END,
    'questions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', q.player_id, 'question', q.question, 'askedBy', q.asked_by_name, 'answer', q.answer, 'answeredBy', q.answered_by_name, 'answeredAt', q.answered_at)), '[]'::jsonb) FROM public.tracker_questions q WHERE q.session_id = v.id));
END;
$$;
-- An empty question takes it away. Changing it clears the answer to the old one.
CREATE FUNCTION public.ask_tracker_question(p_session uuid, p_player uuid, p_question text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tracker_sessions s JOIN public.tracker_numbers n ON n.session_id = s.id AND n.player_id = p_player JOIN public.players p ON p.id = p_player AND p.team_id = s.team_id WHERE s.id = p_session AND public.adds_team_media(s.team_id)) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF COALESCE(btrim(p_question), '') = '' THEN DELETE FROM public.tracker_questions q WHERE q.session_id = p_session AND q.player_id = p_player; RETURN; END IF;
  INSERT INTO public.tracker_questions (session_id, player_id, question, asked_by_name) VALUES (p_session, p_player, btrim(p_question), public.my_name())
  ON CONFLICT (session_id, player_id) DO UPDATE SET question = EXCLUDED.question, asked_by_name = EXCLUDED.asked_by_name, asked_at = now(), answer = NULL, answered_by_name = NULL, answered_at = NULL WHERE tracker_questions.question <> EXCLUDED.question;
END;
$$;
CREATE OR REPLACE FUNCTION public.open_team_media(p_team uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_club public.club_media := public.team_media_club(p_team);
  v_video boolean := COALESCE(v_club.video_on, false);
  v_numbers boolean := COALESCE(v_club.numbers_on, false);
  v_manages boolean := public.manages_team_sharing(p_team);
BEGIN
  IF NOT public.sees_team_media(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.team_media_opened (team_id, user_id) VALUES (p_team, auth.uid()) ON CONFLICT DO NOTHING;
  RETURN jsonb_build_object(
    'videoOn', v_video, 'numbersOn', v_numbers, 'fullMatchesOk', COALESCE(v_club.full_matches_ok, false), 'positionsOn', v_numbers AND COALESCE(v_club.positions_on, false),
    'adds', public.adds_team_media(p_team), 'shares', public.shares_team_media(p_team), 'manages', v_manages,
    'sharing', (SELECT jsonb_build_object('who', COALESCE(s.who_shares, 'manager'), 'distance', COALESCE(s.distance, false), 'sprints', COALESCE(s.sprints, false), 'speed', COALESCE(s.speed, false),
      'clips', COALESCE(s.clips, true), 'fullMatches', COALESCE(s.full_matches, false), 'underEights', COALESCE(s.under_eights, false), 'positions', COALESCE(s.positions, false)) FROM (SELECT 1) one LEFT JOIN public.team_sharing s ON s.team_id = p_team),
    -- Whether, never why or who said so.
    'players', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'number', p.squad_number, 'filming', public.permission_state(p.id, 'filming'), 'tracker', public.permission_state(p.id, 'tracker'),
        'outside', public.permission_state(p.id, 'outside'), 'mayTrack', COALESCE(public.may_wear_tracker(p.id), false), 'position', public.permission_state(p.id, 'position')) ORDER BY p.name), '[]'::jsonb)
      FROM public.players p WHERE p.team_id = p_team AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')),
    'videos', CASE WHEN v_video THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'eventId', v.event_id, 'kind', v.kind, 'title', v.title, 'url', v.url, 'startsAt', v.starts_at_seconds, 'told', v.other_team_told,
        'families', v.families, 'needsCheck', v.needs_check, 'keepUntil', v.keep_until, 'addedBy', v.added_by_name) ORDER BY v.created_at DESC), '[]'::jsonb) FROM public.match_videos v WHERE v.team_id = p_team) ELSE '[]'::jsonb END,
    'sessions', CASE WHEN v_numbers THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'label', s.label, 'match', s.is_match, 'event', s.event_id, 'supplier', s.supplier, 'importedBy', s.imported_by_name, 'sharedAt', s.shared_at,
        'rows', (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', n.player_id, 'minutes', n.minutes, 'distance', n.distance_m, 'highSpeed', n.high_speed_m, 'sprintDistance', n.sprint_m, 'sprints', n.sprints, 'topSpeed', n.top_speed_kmh,
            'keeper', EXISTS (SELECT 1 FROM public.event_player_stats k WHERE k.event_id = s.event_id AND k.player_id = n.player_id AND k.position ILIKE '%keeper%'))), '[]'::jsonb)
          FROM public.tracker_numbers n JOIN public.players p ON p.id = n.player_id AND p.team_id = p_team WHERE n.session_id = s.id)) ORDER BY s.day DESC, s.imported_at DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.tracker_sessions x WHERE x.team_id = p_team ORDER BY x.day DESC, x.imported_at DESC LIMIT 80) s) ELSE '[]'::jsonb END,
    'names', CASE WHEN v_numbers AND public.adds_team_media(p_team) THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('supplier', x.supplier, 'name', x.outside_name, 'player', x.player_id)), '[]'::jsonb) FROM public.tracker_names x WHERE x.team_id = p_team) ELSE '[]'::jsonb END,
    'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'title', COALESCE(NULLIF(btrim(e.opponent), ''), e.title, CASE WHEN e.event_type = 'training' THEN 'Training' ELSE 'Event' END), 'day', e.date::date, 'match', COALESCE(e.event_type IN ('match', 'fixture', 'friendly'), false)) ORDER BY e.date DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.events x WHERE x.team_id = p_team AND x.date::date BETWEEN current_date - 200 AND current_date ORDER BY x.date DESC LIMIT 60) e),
    'opened', CASE WHEN v_manages THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', o.name, 'day', o.day) ORDER BY o.day DESC, o.name), '[]'::jsonb) FROM (
      SELECT COALESCE(NULLIF(btrim(pr.name), ''), 'Staff') AS name, max(m.day) AS day FROM public.team_media_opened m JOIN public.profiles pr ON pr.id = m.user_id WHERE m.team_id = p_team AND m.day > current_date - 60 GROUP BY m.user_id, pr.name) o) END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Families
-- ---------------------------------------------------------------------------
-- One player's session as their family reads it. Nobody calls this directly: the two below decide who is asking.
CREATE FUNCTION public.family_report(p_session uuid, p_player uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('session', x.id, 'player', p.id, 'name', p.name, 'team', x.team_id, 'match', COALESCE(x.is_match, false), 'shared', x.shared_at IS NOT NULL,
    'bands', CASE WHEN f.speed THEN d.bands END,
    'squares', CASE WHEN s.positions AND public.may_show_position(p.id) THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', g.player_id, 'part', g.part, 'squares', g.squares) ORDER BY g.part), '[]'::jsonb) FROM public.tracker_ground g WHERE g.session_id = x.id AND g.player_id = p.id) ELSE '[]'::jsonb END,
    'question', (SELECT jsonb_build_object('question', q.question, 'askedBy', q.asked_by_name, 'answer', q.answer, 'answeredBy', q.answered_by_name) FROM public.tracker_questions q WHERE q.session_id = x.id AND q.player_id = p.id),
    'numbers', (SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', o.id, 'day', o.day, 'label', o.label, 'match', o.is_match, 'supplier', o.supplier, 'minutes', n.minutes,
        'distance', CASE WHEN s.distance THEN n.distance_m END, 'sprintDistance', CASE WHEN s.sprints THEN n.sprint_m END, 'sprints', CASE WHEN s.sprints THEN n.sprints END,
        'highSpeed', CASE WHEN f.speed THEN n.high_speed_m END, 'topSpeed', CASE WHEN f.speed THEN n.top_speed_kmh END)) ORDER BY o.day DESC), '[]'::jsonb)
      FROM public.tracker_numbers n JOIN public.tracker_sessions o ON o.id = n.session_id WHERE n.player_id = p.id AND o.team_id = x.team_id AND (o.shared_at IS NOT NULL OR o.id = x.id)))
  FROM public.tracker_sessions x JOIN public.players p ON p.id = p_player AND p.team_id = x.team_id JOIN public.tracker_numbers me ON me.session_id = x.id AND me.player_id = p.id
  JOIN public.teams t ON t.id = x.team_id JOIN public.club_media m ON m.club_id = t.club_id AND m.numbers_on LEFT JOIN public.team_sharing s ON s.team_id = x.team_id LEFT JOIN public.tracker_detail d ON d.session_id = x.id AND d.player_id = p.id
  -- Speed is never shown for under-13s.
  CROSS JOIN LATERAL (SELECT COALESCE(s.speed AND p.date_of_birth <= (current_date - interval '13 years')::date, false) AS speed) f
  WHERE x.id = p_session AND public.permission_state(p.id, 'tracker') = 'yes';
$$;
CREATE FUNCTION public.open_my_tracker_report(p_session uuid, p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_players up JOIN public.players p ON p.id = up.player_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive') WHERE up.user_id = auth.uid() AND up.player_id = p_player)
    OR NOT EXISTS (SELECT 1 FROM public.tracker_sessions s WHERE s.id = p_session AND s.shared_at IS NOT NULL) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  v := public.family_report(p_session, p_player);
  IF v IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  RETURN v || jsonb_build_object('self', (SELECT bool_and(up.relationship = 'self') FROM public.user_players up WHERE up.user_id = auth.uid() AND up.player_id = p_player));
END;
$$;
-- What a family sees, for staff to look at before they share it.
CREATE FUNCTION public.preview_family_report(p_session uuid, p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.tracker_sessions s WHERE s.id = p_session AND public.sees_team_media(s.team_id)) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  v := public.family_report(p_session, p_player);
  IF v IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  RETURN v || jsonb_build_object('self', true);
END;
$$;
CREATE FUNCTION public.answer_tracker_question(p_session uuid, p_player uuid, p_answer text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.open_my_tracker_report(p_session, p_player);
  UPDATE public.tracker_questions q SET answer = NULLIF(btrim(p_answer), ''), answered_by_name = public.my_name(), answered_at = now() WHERE q.session_id = p_session AND q.player_id = p_player;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.my_family_media()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'player', p.id, 'name', p.name, 'team', t.name, 'nation', c.nation,
    'self', me.self, 'adult', COALESCE(p.date_of_birth <= (current_date - interval '18 years')::date, false),
    'videoOn', COALESCE(m.video_on, false), 'numbersOn', COALESCE(m.numbers_on, false),
    'permissions', (SELECT jsonb_agg(jsonb_build_object('kind', k.kind, 'state', public.permission_state(p.id, k.kind), 'mine', a.agrees, 'at', a.answered_at) ORDER BY k.n)
      FROM (VALUES (1, 'filming'), (2, 'tracker'), (3, 'position'), (4, 'outside')) k(n, kind) LEFT JOIN public.player_permissions a ON a.player_id = p.id AND a.kind = k.kind AND a.user_id = auth.uid()
      WHERE k.kind <> 'position' OR (m.numbers_on AND m.positions_on) OR a.agrees IS NOT NULL),
    'videos', CASE WHEN m.video_on THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'title', v.title, 'url', v.url, 'startsAt', v.starts_at_seconds) ORDER BY v.created_at DESC), '[]'::jsonb)
      FROM public.match_videos v WHERE v.team_id = p.team_id AND v.families AND CASE v.kind WHEN 'clip' THEN COALESCE(s.clips, true) ELSE COALESCE(s.full_matches, false) AND m.full_matches_ok END) ELSE '[]'::jsonb END,
    'numbers', CASE WHEN m.numbers_on AND public.permission_state(p.id, 'tracker') = 'yes' THEN (SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'day', x.day, 'label', x.label, 'match', x.is_match, 'supplier', x.supplier, 'minutes', n.minutes,
        'distance', CASE WHEN s.distance THEN n.distance_m END, 'sprintDistance', CASE WHEN s.sprints THEN n.sprint_m END, 'sprints', CASE WHEN s.sprints THEN n.sprints END,
        'highSpeed', CASE WHEN s.speed AND p.date_of_birth <= (current_date - interval '13 years')::date THEN n.high_speed_m END,
        'topSpeed', CASE WHEN s.speed AND p.date_of_birth <= (current_date - interval '13 years')::date THEN n.top_speed_kmh END)) ORDER BY x.day DESC), '[]'::jsonb)
      FROM public.tracker_numbers n JOIN public.tracker_sessions x ON x.id = n.session_id WHERE n.player_id = p.id AND x.team_id = p.team_id AND x.shared_at IS NOT NULL) ELSE '[]'::jsonb END
  ) ORDER BY p.name, t.name), '[]'::jsonb)
  FROM (SELECT up.player_id, bool_and(up.relationship = 'self') AS self FROM public.user_players up WHERE up.user_id = auth.uid() GROUP BY up.player_id) me
  JOIN public.players p ON p.id = me.player_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive') JOIN public.teams t ON t.id = p.team_id
  LEFT JOIN public.clubs c ON c.id = t.club_id LEFT JOIN public.club_media m ON m.club_id = t.club_id LEFT JOIN public.team_sharing s ON s.team_id = t.id;
$$;

-- ---------------------------------------------------------------------------
-- 6. Who may call what
-- ---------------------------------------------------------------------------
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['may_show_position(uuid)', 'forget_player_ground()', 'family_report(uuid, uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['save_club_media(uuid, text, boolean, boolean, boolean, date, text, boolean)', 'save_team_sharing(uuid, text, boolean, boolean, boolean, boolean, boolean, boolean, boolean)', 'start_tracker_detail(uuid, boolean)',
    'save_tracker_detail(uuid, jsonb)', 'turn_tracker_part(uuid, integer)', 'open_tracker_report(uuid)', 'ask_tracker_question(uuid, uuid, text)', 'open_my_tracker_report(uuid, uuid)', 'preview_family_report(uuid, uuid)', 'answer_tracker_question(uuid, uuid, text)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;
