-- Every academy squad's calendar in one list, and a season added in one go.
CREATE FUNCTION public.academy_fixtures(p_academy uuid, p_from date, p_to date)
RETURNS TABLE(id uuid, team_id uuid, team_name text, age_group text, event_type text, title text, opponent text, day date, start_time text, end_time text, meet_time text, place text, home boolean, notes text, runs boolean, going integer, waiting integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  WITH mine AS (SELECT t.id, t.name, t.age_group, public.runs_team(t.id) AS runs FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id WHERE s.academy_id = p_academy AND public.follows_academy_team(t.id)),
  found AS (SELECT e.*, m.name AS team_name, m.age_group, m.runs FROM mine m JOIN public.events e ON e.team_id = m.id WHERE e.date BETWEEN p_from AND LEAST(p_to, p_from + 400)),
  asked AS (
    SELECT i.event_id, i.player_id FROM found f JOIN public.event_invitations i ON i.event_id = f.id WHERE i.player_id IS NOT NULL AND f.runs AND f.date >= current_date
    UNION SELECT f.id, p.id FROM found f JOIN public.players p ON p.team_id = f.team_id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
      WHERE f.runs AND f.date >= current_date AND NOT EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = f.id)
    UNION SELECT f.id, c.player_id FROM found f JOIN public.player_call_ups c ON c.event_id = f.id AND c.status = 'agreed' WHERE f.runs AND f.date >= current_date),
  replies AS (SELECT q.event_id, count(*) FILTER (WHERE a.status = 'available')::integer AS going, count(*) FILTER (WHERE COALESCE(a.status, 'pending') = 'pending')::integer AS waiting
    FROM asked q LEFT JOIN public.event_availability a ON a.event_id = q.event_id AND a.player_id = q.player_id AND a.role = 'player' GROUP BY 1)
  SELECT f.id, f.team_id, f.team_name, f.age_group, f.event_type, f.title, f.opponent, f.date, to_char(f.start_time, 'HH24:MI'), to_char(f.end_time, 'HH24:MI'), to_char(f.meeting_time, 'HH24:MI'), f.location, f.is_home, f.description, f.runs,
    r.going, r.waiting
  FROM found f LEFT JOIN replies r ON r.event_id = f.id ORDER BY f.date, f.start_time NULLS FIRST, public.age_of_group(f.age_group), f.team_name, f.id;
$$;

-- Adds fixtures for squads the person runs: all of them or none. One already in the calendar is left as it is.
-- No invitations are written, which means everyone in the squad is asked, including a player who joins it before the day.
CREATE FUNCTION public.add_academy_fixtures(p_academy uuid, p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  r record; v_id uuid; v_added uuid[] := '{}'; v_known integer := 0;
BEGIN
  IF auth.uid() IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  FOR r IN SELECT x.*, t.game_format, t.game_duration, t.id AS team, public.runs_team(t.id) AS runs
    FROM jsonb_to_recordset(p_rows) AS x("teamId" uuid, type text, title text, opponent text, date date, "startTime" time, "endTime" time, "meetTime" time, place text, home boolean, notes text)
    LEFT JOIN public.academy_squads s ON s.team_id = x."teamId" AND s.academy_id = p_academy LEFT JOIN public.teams t ON t.id = s.team_id
  LOOP
    IF r.team IS NULL OR NOT r.runs THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
    IF r.type IS NULL OR r.type NOT IN ('training', 'fixture', 'friendly', 'tournament', 'festival', 'social') OR r.date IS NULL OR r.date NOT BETWEEN current_date - 400 AND current_date + 800
       OR btrim(COALESCE(r.title, '')) = '' OR length(r.title) > 200 OR length(r.opponent) > 120 OR length(r.place) > 300 OR length(r.notes) > 2000 THEN
      RAISE EXCEPTION 'fixture_details' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.events e WHERE e.team_id = r.team AND e.date = r.date AND e.event_type = r.type AND lower(btrim(COALESCE(e.opponent, e.title))) = lower(btrim(COALESCE(r.opponent, r.title)))
      AND (e.start_time IS NOT DISTINCT FROM r."startTime" OR r.type <> 'training')) THEN v_known := v_known + 1; CONTINUE; END IF;
    INSERT INTO public.events (team_id, title, event_type, date, start_time, end_time, meeting_time, location, opponent, is_home, description, game_format, game_duration)
    VALUES (r.team, btrim(r.title), r.type, r.date, r."startTime", r."endTime", r."meetTime", NULLIF(btrim(r.place), ''), NULLIF(btrim(r.opponent), ''), r.home, NULLIF(btrim(r.notes), ''), r.game_format, r.game_duration)
    RETURNING id INTO v_id;
    INSERT INTO public.event_teams (event_id, team_id, team_number, start_time, meeting_time) VALUES (v_id, r.team, 1, r."startTime", r."meetTime");
    v_added := v_added || v_id;
  END LOOP;
  -- Who to tell about a single one. A whole season is not a reason to buzz every phone.
  RETURN jsonb_build_object('added', to_jsonb(v_added), 'known', v_known,
    'asked', CASE WHEN cardinality(v_added) = 1 THEN (SELECT COALESCE(jsonb_agg(DISTINCT x.user_id), '[]'::jsonb) FROM public.event_people(v_added) x WHERE x.user_id <> auth.uid()) ELSE '[]'::jsonb END);
END $$;
REVOKE ALL ON FUNCTION public.academy_fixtures(uuid, date, date), public.add_academy_fixtures(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.academy_fixtures(uuid, date, date), public.add_academy_fixtures(uuid, jsonb) TO authenticated, service_role;
