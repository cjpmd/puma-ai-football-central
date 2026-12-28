-- Match video links, team clips and tracker numbers; a family's permission for each; what a team manager lets families see; and each
-- club's nation. The tables are closed: everything goes through the functions here, which decide first who is asking.

-- ---------------------------------------------------------------------------
-- 1. Nation. Clubs so far have all been shown Scotland's rules, so they keep them; a new club says where it plays.
-- ---------------------------------------------------------------------------
ALTER TABLE public.clubs ADD COLUMN nation text CHECK (nation IN ('scotland', 'england', 'wales', 'northern_ireland'));
UPDATE public.clubs SET nation = 'scotland';

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
-- The club decides whether any of this is on, and only once its data protection assessment is signed.
CREATE TABLE public.club_media (
  club_id uuid PRIMARY KEY REFERENCES public.clubs(id) ON DELETE CASCADE,
  video_on boolean NOT NULL DEFAULT false,
  numbers_on boolean NOT NULL DEFAULT false,
  full_matches_ok boolean NOT NULL DEFAULT false,
  assessment_signed_on date,
  assessment_signed_by text CHECK (length(assessment_signed_by) <= 120),
  updated_by_name text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT club_media_signed CHECK (NOT (video_on OR numbers_on) OR (assessment_signed_on IS NOT NULL AND btrim(COALESCE(assessment_signed_by, '')) <> ''))
);
-- The team manager decides what families are shown.
CREATE TABLE public.team_sharing (
  team_id uuid PRIMARY KEY REFERENCES public.teams(id) ON DELETE CASCADE,
  who_shares text NOT NULL DEFAULT 'manager' CHECK (who_shares IN ('manager', 'coaches')),
  distance boolean NOT NULL DEFAULT false,
  sprints boolean NOT NULL DEFAULT false,
  speed boolean NOT NULL DEFAULT false,
  clips boolean NOT NULL DEFAULT true,
  full_matches boolean NOT NULL DEFAULT false,
  under_eights boolean NOT NULL DEFAULT false,
  updated_by_name text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One answer from each person who can give one. Any no is a no.
CREATE TABLE public.player_permissions (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('filming', 'tracker', 'outside')),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agrees boolean NOT NULL,
  child_asked boolean NOT NULL DEFAULT false,
  answered_by_name text NOT NULL,
  wording text NOT NULL DEFAULT '2027-01',
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, kind, user_id)
);
CREATE TABLE public.player_permission_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  kind text NOT NULL,
  agrees boolean NOT NULL,
  answered_by_name text NOT NULL,
  wording text NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX player_permission_log_player ON public.player_permission_log (player_id);
-- A link to where the video already is. Origin never holds the film.
CREATE TABLE public.match_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('match', 'clip')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  url text NOT NULL CHECK (url ~ '^https://' AND length(url) <= 500),
  starts_at_seconds integer CHECK (starts_at_seconds BETWEEN 0 AND 36000),
  other_team_told boolean NOT NULL DEFAULT false,
  families boolean NOT NULL DEFAULT false,
  -- Someone in it has since said no to being filmed. Hidden from families until staff have looked.
  needs_check boolean NOT NULL DEFAULT false,
  keep_until date NOT NULL,
  added_by_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT match_videos_told CHECK (kind <> 'match' OR other_team_told),
  CONSTRAINT match_videos_checked CHECK (NOT (families AND needs_check))
);
CREATE INDEX match_videos_team ON public.match_videos (team_id, created_at DESC);
CREATE INDEX match_videos_event ON public.match_videos (event_id);
CREATE TABLE public.tracker_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  day date NOT NULL,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 120),
  supplier text NOT NULL CHECK (supplier IN ('catapult', 'statsports', 'playerdata', 'other')),
  imported_by_name text NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  shared_at timestamptz,
  shared_by_name text,
  UNIQUE (team_id, day, supplier, label)
);
CREATE INDEX tracker_sessions_event ON public.tracker_sessions (event_id);
CREATE TABLE public.tracker_numbers (
  session_id uuid NOT NULL REFERENCES public.tracker_sessions(id) ON DELETE CASCADE,
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  minutes numeric(5,1) CHECK (minutes > 0 AND minutes <= 300),
  distance_m numeric(7,1) CHECK (distance_m BETWEEN 0 AND 30000),
  high_speed_m numeric(7,1) CHECK (high_speed_m BETWEEN 0 AND 30000),
  sprint_m numeric(7,1) CHECK (sprint_m BETWEEN 0 AND 30000),
  sprints integer CHECK (sprints BETWEEN 0 AND 500),
  top_speed_kmh numeric(4,1) CHECK (top_speed_kmh BETWEEN 0 AND 45),
  PRIMARY KEY (session_id, player_id),
  CONSTRAINT tracker_numbers_some CHECK (num_nonnulls(distance_m, high_speed_m, sprint_m, sprints, top_speed_kmh) > 0),
  CONSTRAINT tracker_numbers_add_up CHECK (COALESCE(high_speed_m, 0) <= COALESCE(distance_m, 30000) AND COALESCE(sprint_m, 0) <= COALESCE(distance_m, 30000))
);
CREATE INDEX tracker_numbers_player ON public.tracker_numbers (player_id);
-- Which name in a supplier's file is which player, as staff matched them.
CREATE TABLE public.tracker_names (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  supplier text NOT NULL,
  outside_name text NOT NULL CHECK (length(outside_name) BETWEEN 1 AND 160),
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, supplier, outside_name)
);
CREATE INDEX tracker_names_player ON public.tracker_names (player_id);
-- Which staff opened a team's numbers and video, once a day each.
CREATE TABLE public.team_media_opened (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT current_date,
  PRIMARY KEY (team_id, user_id, day)
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['club_media', 'team_sharing', 'player_permissions', 'player_permission_log', 'match_videos', 'tracker_sessions', 'tracker_numbers', 'tracker_names', 'team_media_opened'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Who is asking
-- ---------------------------------------------------------------------------
-- People who work with this squad now. Not club or system administrators, team helpers or scouts.
CREATE FUNCTION public.adds_team_media(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'admin'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_admin', 'academy_coach', 'analyst']));
$$;
CREATE FUNCTION public.sees_team_media(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.adds_team_media(p_team)
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio']));
$$;
CREATE FUNCTION public.manages_team_sharing(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND ut.role IN ('team_manager', 'manager', 'admin'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy']));
$$;
CREATE FUNCTION public.shares_team_media(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.manages_team_sharing(p_team)
    OR (public.adds_team_media(p_team) AND EXISTS (SELECT 1 FROM public.team_sharing s WHERE s.team_id = p_team AND s.who_shares = 'coaches'));
$$;
CREATE FUNCTION public.runs_club_media(p_club uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = p_club AND uc.user_id = auth.uid() AND uc.role IN ('club_admin', 'club_chair'));
$$;
-- 'yes', 'no' or 'waiting'. A player is under 18 unless a birth date says otherwise. Only people linked to the player now count.
CREATE FUNCTION public.permission_state(p_player uuid, p_kind text)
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
    ELSE 'waiting' END;
$$;
CREATE FUNCTION public.may_wear_tracker(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.permission_state(p.id, 'tracker') = 'yes'
    AND (p.date_of_birth <= (current_date - interval '8 years')::date OR COALESCE((SELECT s.under_eights FROM public.team_sharing s WHERE s.team_id = p.team_id), false))
  FROM public.players p WHERE p.id = p_player;
$$;

-- ---------------------------------------------------------------------------
-- 4. The club and the team manager
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.open_club_media(p_club uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.runs_club_media(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_build_object('nation', c.nation, 'videoOn', COALESCE(m.video_on, false), 'numbersOn', COALESCE(m.numbers_on, false), 'fullMatchesOk', COALESCE(m.full_matches_ok, false),
      'signedOn', m.assessment_signed_on, 'signedBy', m.assessment_signed_by)
    FROM public.clubs c LEFT JOIN public.club_media m ON m.club_id = c.id WHERE c.id = p_club);
END;
$$;
CREATE FUNCTION public.save_club_media(p_club uuid, p_nation text, p_video boolean, p_numbers boolean, p_full_matches boolean, p_signed_on date, p_signed_by text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.runs_club_media(p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_signed_on > current_date THEN RAISE EXCEPTION 'signed_later'; END IF;
  UPDATE public.clubs SET nation = p_nation WHERE id = p_club;
  INSERT INTO public.club_media (club_id, video_on, numbers_on, full_matches_ok, assessment_signed_on, assessment_signed_by, updated_by_name, updated_at)
  VALUES (p_club, p_video, p_numbers, p_full_matches, p_signed_on, NULLIF(btrim(p_signed_by), ''), public.my_name(), now())
  ON CONFLICT (club_id) DO UPDATE SET video_on = EXCLUDED.video_on, numbers_on = EXCLUDED.numbers_on, full_matches_ok = EXCLUDED.full_matches_ok, assessment_signed_on = EXCLUDED.assessment_signed_on,
    assessment_signed_by = EXCLUDED.assessment_signed_by, updated_by_name = EXCLUDED.updated_by_name, updated_at = now();
END;
$$;
CREATE FUNCTION public.save_team_sharing(p_team uuid, p_who text, p_distance boolean, p_sprints boolean, p_speed boolean, p_clips boolean, p_full_matches boolean, p_under_eights boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.manages_team_sharing(p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.team_sharing (team_id, who_shares, distance, sprints, speed, clips, full_matches, under_eights, updated_by_name, updated_at)
  VALUES (p_team, p_who, p_distance, p_sprints, p_speed, p_clips, p_full_matches, p_under_eights, public.my_name(), now())
  ON CONFLICT (team_id) DO UPDATE SET who_shares = EXCLUDED.who_shares, distance = EXCLUDED.distance, sprints = EXCLUDED.sprints, speed = EXCLUDED.speed, clips = EXCLUDED.clips,
    full_matches = EXCLUDED.full_matches, under_eights = EXCLUDED.under_eights, updated_by_name = EXCLUDED.updated_by_name, updated_at = now();
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. A family's answer
-- ---------------------------------------------------------------------------
-- A parent's yes says the child was asked too. A player under 18 can say no on their own, and take that back, but their yes alone isn't enough.
CREATE FUNCTION public.answer_permission(p_player uuid, p_kind text, p_agrees boolean, p_child_asked boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_relationship text;
BEGIN
  SELECT up.relationship INTO v_relationship FROM public.user_players up WHERE up.user_id = auth.uid() AND up.player_id = p_player ORDER BY (up.relationship = 'self') LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF v_relationship IS DISTINCT FROM 'self' AND EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND p.date_of_birth <= (current_date - interval '18 years')::date) THEN RAISE EXCEPTION 'adult_answers'; END IF;
  IF p_agrees AND v_relationship IS DISTINCT FROM 'self' AND NOT p_child_asked THEN RAISE EXCEPTION 'ask_the_child'; END IF;
  INSERT INTO public.player_permissions (player_id, kind, user_id, agrees, child_asked, answered_by_name, answered_at)
  VALUES (p_player, p_kind, auth.uid(), p_agrees, p_agrees AND p_child_asked, public.my_name(), now())
  ON CONFLICT (player_id, kind, user_id) DO UPDATE SET agrees = EXCLUDED.agrees, child_asked = EXCLUDED.child_asked, answered_by_name = EXCLUDED.answered_by_name, wording = EXCLUDED.wording, answered_at = now();
  INSERT INTO public.player_permission_log (player_id, kind, agrees, answered_by_name, wording) VALUES (p_player, p_kind, p_agrees, public.my_name(), '2027-01');
  IF NOT p_agrees AND p_kind = 'tracker' THEN
    DELETE FROM public.tracker_numbers WHERE player_id = p_player;
    DELETE FROM public.tracker_names WHERE player_id = p_player;
  ELSIF NOT p_agrees AND p_kind = 'filming' THEN
    -- Which film a child is in is only known from who played, so anything they could be in is hidden and looked at.
    UPDATE public.match_videos v SET families = false, needs_check = true FROM public.players p
    WHERE p.id = p_player AND (EXISTS (SELECT 1 FROM public.event_player_stats s WHERE s.event_id = v.event_id AND s.player_id = p_player)
      OR (v.team_id = p.team_id AND NOT EXISTS (SELECT 1 FROM public.event_player_stats s WHERE s.event_id = v.event_id)));
    UPDATE public.academy_goal_clips SET audience = 'staff' WHERE player_id = p_player;
  END IF;
END;
$$;
-- No new clip of a player who said no, wherever it is added from.
CREATE FUNCTION public.guard_goal_clip()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.audience = 'family') AND public.permission_state(NEW.player_id, 'filming') = 'no' THEN RAISE EXCEPTION 'no_filming'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER academy_goal_clips_permission BEFORE INSERT OR UPDATE OF audience, player_id, url ON public.academy_goal_clips FOR EACH ROW EXECUTE FUNCTION public.guard_goal_clip();

-- ---------------------------------------------------------------------------
-- 6. Staff: video and numbers
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.team_media_club(p_team uuid)
RETURNS public.club_media LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m FROM public.teams t JOIN public.club_media m ON m.club_id = t.club_id WHERE t.id = p_team;
$$;
CREATE FUNCTION public.save_match_video(p_team uuid, p_id uuid, p_event uuid, p_kind text, p_title text, p_url text, p_starts_at integer, p_told boolean, p_families boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_was boolean := COALESCE((SELECT families FROM public.match_videos WHERE id = p_id), false);
BEGIN
  IF NOT public.adds_team_media(p_team) OR (p_families AND NOT v_was AND NOT public.shares_team_media(p_team)) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((public.team_media_club(p_team)).video_on, false) THEN RAISE EXCEPTION 'video_off'; END IF;
  IF p_event IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND e.team_id = p_team) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF p_kind = 'match' AND NOT p_told THEN RAISE EXCEPTION 'tell_other_team'; END IF;
  IF p_id IS NULL THEN
    INSERT INTO public.match_videos (team_id, event_id, kind, title, url, starts_at_seconds, other_team_told, families, keep_until, added_by_name)
    SELECT p_team, p_event, p_kind, btrim(p_title), btrim(p_url), p_starts_at, p_told, p_families, GREATEST(t.season_end::date, current_date) + 30, public.my_name() FROM public.teams t WHERE t.id = p_team RETURNING id INTO v_id;
  ELSE
    UPDATE public.match_videos SET event_id = p_event, kind = p_kind, title = btrim(p_title), url = btrim(p_url), starts_at_seconds = p_starts_at, other_team_told = p_told, families = p_families, needs_check = false
    WHERE id = p_id AND team_id = p_team RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  END IF;
  RETURN v_id;
END;
$$;
CREATE FUNCTION public.keep_match_video(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.match_videos v SET keep_until = (v.keep_until + interval '1 year')::date WHERE v.id = p_id AND public.adds_team_media(v.team_id) AND v.keep_until < current_date + 90;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END;
$$;
CREATE FUNCTION public.remove_match_video(p_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.match_videos v WHERE v.id = p_id AND public.adds_team_media(v.team_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END;
$$;
-- One file. All of it goes in or none of it, and a player without permission stops it rather than being dropped unseen.
CREATE FUNCTION public.import_tracker(p_team uuid, p_event uuid, p_day date, p_label text, p_supplier text, p_rows jsonb)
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
    INSERT INTO public.tracker_sessions (team_id, event_id, day, label, supplier, imported_by_name) VALUES (p_team, p_event, p_day, btrim(p_label), p_supplier, public.my_name()) RETURNING id INTO v_id;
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
CREATE FUNCTION public.share_tracker(p_session uuid, p_share boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.tracker_sessions s SET shared_at = CASE WHEN p_share THEN now() END, shared_by_name = CASE WHEN p_share THEN public.my_name() END WHERE s.id = p_session AND public.shares_team_media(s.team_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END;
$$;
CREATE FUNCTION public.remove_tracker(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.tracker_sessions s WHERE s.id = p_session AND public.adds_team_media(s.team_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
END;
$$;
-- The teams the caller can open.
CREATE FUNCTION public.media_teams()
RETURNS TABLE (team_id uuid, team_name text, club_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.name, c.name FROM public.teams t LEFT JOIN public.clubs c ON c.id = t.club_id
  WHERE (t.id IN (SELECT ut.team_id FROM public.user_teams ut WHERE ut.user_id = auth.uid())
    OR t.id IN (SELECT s.team_id FROM public.academy_squads s JOIN public.user_academies ua ON ua.academy_id = s.academy_id WHERE ua.user_id = auth.uid())) AND public.sees_team_media(t.id)
  ORDER BY t.name;
$$;
CREATE FUNCTION public.open_team_media(p_team uuid)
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
    'videoOn', v_video, 'numbersOn', v_numbers, 'fullMatchesOk', COALESCE(v_club.full_matches_ok, false),
    'adds', public.adds_team_media(p_team), 'shares', public.shares_team_media(p_team), 'manages', v_manages,
    'sharing', (SELECT jsonb_build_object('who', COALESCE(s.who_shares, 'manager'), 'distance', COALESCE(s.distance, false), 'sprints', COALESCE(s.sprints, false), 'speed', COALESCE(s.speed, false),
      'clips', COALESCE(s.clips, true), 'fullMatches', COALESCE(s.full_matches, false), 'underEights', COALESCE(s.under_eights, false)) FROM (SELECT 1) one LEFT JOIN public.team_sharing s ON s.team_id = p_team),
    -- Whether, never why or who said so.
    'players', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'number', p.squad_number, 'filming', public.permission_state(p.id, 'filming'), 'tracker', public.permission_state(p.id, 'tracker'),
        'outside', public.permission_state(p.id, 'outside'), 'mayTrack', COALESCE(public.may_wear_tracker(p.id), false)) ORDER BY p.name), '[]'::jsonb)
      FROM public.players p WHERE p.team_id = p_team AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')),
    'videos', CASE WHEN v_video THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'eventId', v.event_id, 'kind', v.kind, 'title', v.title, 'url', v.url, 'startsAt', v.starts_at_seconds, 'told', v.other_team_told,
        'families', v.families, 'needsCheck', v.needs_check, 'keepUntil', v.keep_until, 'addedBy', v.added_by_name) ORDER BY v.created_at DESC), '[]'::jsonb) FROM public.match_videos v WHERE v.team_id = p_team) ELSE '[]'::jsonb END,
    'sessions', CASE WHEN v_numbers THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'label', s.label, 'supplier', s.supplier, 'importedBy', s.imported_by_name, 'sharedAt', s.shared_at,
        'rows', (SELECT COALESCE(jsonb_agg(jsonb_build_object('player', n.player_id, 'minutes', n.minutes, 'distance', n.distance_m, 'highSpeed', n.high_speed_m, 'sprintDistance', n.sprint_m, 'sprints', n.sprints, 'topSpeed', n.top_speed_kmh)), '[]'::jsonb)
          FROM public.tracker_numbers n JOIN public.players p ON p.id = n.player_id AND p.team_id = p_team WHERE n.session_id = s.id)) ORDER BY s.day DESC, s.imported_at DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.tracker_sessions x WHERE x.team_id = p_team ORDER BY x.day DESC, x.imported_at DESC LIMIT 40) s) ELSE '[]'::jsonb END,
    'names', CASE WHEN v_numbers AND public.adds_team_media(p_team) THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('supplier', x.supplier, 'name', x.outside_name, 'player', x.player_id)), '[]'::jsonb) FROM public.tracker_names x WHERE x.team_id = p_team) ELSE '[]'::jsonb END,
    'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'title', COALESCE(NULLIF(btrim(e.opponent), ''), e.title, CASE WHEN e.event_type = 'training' THEN 'Training' ELSE 'Event' END), 'day', e.date::date, 'match', COALESCE(e.event_type IN ('match', 'fixture', 'friendly'), false)) ORDER BY e.date DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.events x WHERE x.team_id = p_team AND x.date::date BETWEEN current_date - 200 AND current_date ORDER BY x.date DESC LIMIT 60) e),
    'opened', CASE WHEN v_manages THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', o.name, 'day', o.day) ORDER BY o.day DESC, o.name), '[]'::jsonb) FROM (
      SELECT COALESCE(NULLIF(btrim(pr.name), ''), 'Staff') AS name, max(m.day) AS day FROM public.team_media_opened m JOIN public.profiles pr ON pr.id = m.user_id WHERE m.team_id = p_team AND m.day > current_date - 60 GROUP BY m.user_id, pr.name) o) END);
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Families: their own player, and only what staff have shared and the manager allows
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.my_family_media()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'player', p.id, 'name', p.name, 'team', t.name, 'nation', c.nation,
    'self', me.self, 'adult', COALESCE(p.date_of_birth <= (current_date - interval '18 years')::date, false),
    'videoOn', COALESCE(m.video_on, false), 'numbersOn', COALESCE(m.numbers_on, false),
    'permissions', (SELECT jsonb_agg(jsonb_build_object('kind', k.kind, 'state', public.permission_state(p.id, k.kind), 'mine', a.agrees, 'at', a.answered_at) ORDER BY k.n)
      FROM (VALUES (1, 'filming'), (2, 'tracker'), (3, 'outside')) k(n, kind) LEFT JOIN public.player_permissions a ON a.player_id = p.id AND a.kind = k.kind AND a.user_id = auth.uid()),
    'videos', CASE WHEN m.video_on THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'kind', v.kind, 'title', v.title, 'url', v.url, 'startsAt', v.starts_at_seconds) ORDER BY v.created_at DESC), '[]'::jsonb)
      FROM public.match_videos v WHERE v.team_id = p.team_id AND v.families AND CASE v.kind WHEN 'clip' THEN COALESCE(s.clips, true) ELSE COALESCE(s.full_matches, false) AND m.full_matches_ok END) ELSE '[]'::jsonb END,
    'numbers', CASE WHEN m.numbers_on AND public.permission_state(p.id, 'tracker') = 'yes' THEN (SELECT COALESCE(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'day', x.day, 'label', x.label, 'supplier', x.supplier, 'minutes', n.minutes,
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
-- 8. Tidying up, once a day
-- ---------------------------------------------------------------------------
-- Video links go when their date passes. Numbers stay for this season and the last.
CREATE FUNCTION public.clear_old_media()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.match_videos WHERE keep_until < current_date;
  DELETE FROM public.tracker_sessions WHERE day < make_date(extract(year FROM current_date - interval '6 months')::integer - 1, 7, 1);
  DELETE FROM public.team_media_opened WHERE day < current_date - 365;
$$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-old-media', '7 4 * * *', 'SELECT public.clear_old_media()');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 9. Who may call what
-- ---------------------------------------------------------------------------
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['adds_team_media(uuid)', 'sees_team_media(uuid)', 'manages_team_sharing(uuid)', 'shares_team_media(uuid)', 'runs_club_media(uuid)', 'permission_state(uuid, text)', 'may_wear_tracker(uuid)',
    'team_media_club(uuid)', 'guard_goal_clip()', 'clear_old_media()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
  FOREACH f IN ARRAY ARRAY['open_club_media(uuid)', 'save_club_media(uuid, text, boolean, boolean, boolean, date, text)', 'save_team_sharing(uuid, text, boolean, boolean, boolean, boolean, boolean, boolean)',
    'answer_permission(uuid, text, boolean, boolean)', 'save_match_video(uuid, uuid, uuid, text, text, text, integer, boolean, boolean)', 'keep_match_video(uuid)', 'remove_match_video(uuid)',
    'import_tracker(uuid, uuid, date, text, text, jsonb)', 'share_tracker(uuid, boolean)', 'remove_tracker(uuid)', 'media_teams()', 'open_team_media(uuid)', 'my_family_media()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', f);
  END LOOP;
END $$;
