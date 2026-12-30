-- Teams, call-ups, fixtures and the end-of-year move. Needs a copy with every migration, unlike the cut-down one run.sh makes:
--   psql -v ON_ERROR_STOP=1 -X -q -At -f supabase/tests/academy/squads.sql
-- Everything is rolled back.
BEGIN;
SET client_min_messages = warning;
CREATE SCHEMA t; GRANT USAGE ON SCHEMA t TO authenticated;
CREATE TABLE t.passed (what text); GRANT ALL ON t.passed TO authenticated;
CREATE FUNCTION t.id(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
-- Runs a query as somebody and compares the one value it gives, or the refusal.
CREATE FUNCTION t.gives(who int, q text, want text, what text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', t.id(who), 'role', 'authenticated')::text, true), set_config('request.jwt.claim.sub', t.id(who)::text, true);
  SET LOCAL ROLE authenticated;
  BEGIN EXECUTE q INTO got; EXCEPTION WHEN OTHERS THEN got := 'refused: ' || SQLERRM; END;
  RESET ROLE;
  IF got IS DISTINCT FROM want AND NOT (want = 'refused' AND got LIKE 'refused%') THEN RAISE EXCEPTION '%: got "%", wanted "%"', what, got, want; END IF;
  INSERT INTO t.passed VALUES (what);
END $$;
CREATE FUNCTION t.does(who int, q text, what text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN PERFORM t.gives(who, 'WITH x AS (SELECT (' || q || ')::text) SELECT ''ok'' FROM (SELECT count(*) FROM x) y', 'ok', what); END $$;

-- 1 head, 2 administrator, 3 coach of the 13s, 4 coach of the 14s, 5 parent of a 13, 6 parent in the 14s, 7 a club coach outside, 8 physio, 9 someone else
INSERT INTO auth.users (id, email) SELECT t.id(n), 'p' || n || '@example.test' FROM generate_series(1, 9) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@example.test', ARRAY[]::text[] FROM generate_series(1, 9) n ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
SET session_replication_role = replica; INSERT INTO clubs (id, name, user_group_tier) VALUES (t.id(100), 'Test FC', 'amateur_professional'); SET session_replication_role = origin;
INSERT INTO teams (id, name, age_group, season_start, season_end, game_format, club_id) SELECT t.id(200 + n), 'Test U' || n || 's', 'U' || n, make_date(EXTRACT(year FROM current_date)::int, 8, 1), make_date(EXTRACT(year FROM current_date)::int + 1, 6, 30), '9-a-side', t.id(100) FROM unnest(ARRAY[12, 13, 14]) n;
INSERT INTO teams (id, name, age_group, season_start, season_end, game_format, club_id) VALUES (t.id(290), 'Community', 'U13', current_date, current_date + 300, '9-a-side', t.id(100));
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(300), 'Test Academy', t.id(100), 'cas');
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(3), t.id(213), 'team_coach'), (t.id(4), t.id(214), 'team_manager'), (t.id(7), t.id(290), 'team_manager'), (t.id(5), t.id(213), 'team_parent'), (t.id(6), t.id(214), 'team_parent');
INSERT INTO user_academies (user_id, academy_id, role) VALUES (t.id(1), t.id(300), 'head_of_academy'), (t.id(2), t.id(300), 'academy_admin'), (t.id(8), t.id(300), 'physio');
INSERT INTO academy_squads (team_id, academy_id) SELECT t.id(200 + n), t.id(300) FROM unnest(ARRAY[12, 13, 14]) n;
CREATE TEMP TABLE season AS SELECT EXTRACT(year FROM current_date)::int - CASE WHEN EXTRACT(month FROM current_date) < 7 THEN 1 ELSE 0 END AS y;
-- Players n0..n2 of each squad, born in the right year for it; 1213 is in the 13s and young enough for the 12s.
INSERT INTO players (id, team_id, name, squad_number, type, date_of_birth) SELECT t.id(1000 + s * 10 + k), t.id(200 + s), 'Player ' || s || k || ' Surname', k + 1, 'outfield', make_date((SELECT y FROM season) - s + 1, 5, 1) FROM unnest(ARRAY[12, 13, 14]) s, generate_series(0, 2) k;
INSERT INTO players (id, team_id, name, squad_number, type, date_of_birth) VALUES (t.id(1213), t.id(213), 'Young One', 9, 'outfield', make_date((SELECT y FROM season) - 11, 5, 1)), (t.id(1290), t.id(290), 'Club Child', 1, 'outfield', make_date((SELECT y FROM season) - 12, 5, 1));
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(5), t.id(1130), 'parent'), (t.id(6), t.id(1140), 'parent');
INSERT INTO player_medical (player_id, conditions) VALUES (t.id(1130), 'Asthma') ON CONFLICT (player_id) DO UPDATE SET conditions = 'Asthma';

-- Running every team ----------------------------------------------------------
SELECT t.gives(1, 'SELECT count(*)::text FROM user_teams WHERE through_academy', '3', 'the head runs all three squads');
SELECT t.gives(2, format('SELECT runs_team(%L)::text', t.id(212)), 'true', 'so does the administrator');
SELECT t.gives(1, format('SELECT runs_team(%L)::text', t.id(290)), 'false', 'and not a team outside the academy');
SELECT t.gives(1, format('SELECT conditions FROM player_medical WHERE player_id = %L', t.id(1130)), 'Asthma', 'the head reads medical notes');
SELECT t.gives(2, 'SELECT count(*)::text FROM player_medical', '0', 'the administrator does not');
SELECT t.gives(3, 'SELECT count(*)::text FROM player_medical', '1', 'the coach does');
SELECT t.gives(2, format('INSERT INTO player_medical (player_id, conditions) VALUES (%L, ''x'') RETURNING ''y''', t.id(1131)), 'refused', 'the administrator cannot write one');
SELECT t.gives(2, format('SELECT cares_on_team_trips(%L)::text', t.id(213)), 'false', 'or see health answers for a trip');
SELECT t.gives(1, format('SELECT string_agg(name, '','' ORDER BY name) FROM get_consolidated_team_staff(%L)', t.id(213)), 'Person 3', 'leading the academy is not being on the staff');
SELECT t.gives(4, format('SELECT jsonb_array_length(staff)::text FROM academy_teams(%L) WHERE team_id = %L', t.id(300), t.id(214)), '1', 'nor on the academy list');
SELECT t.gives(3, format('SELECT string_agg(team_name, '','') FROM academy_teams(%L)', t.id(300)), 'Test U13s', 'a coach lists only their own');
SELECT t.gives(7, format('SELECT count(*)::text FROM academy_teams(%L)', t.id(300)), '0', 'somebody outside lists none');
SELECT t.gives(3, format('SELECT create_academy_team(%L, ''Test U15s'', ''U15'', ''11-a-side'')::text', t.id(300)), 'refused', 'a coach cannot make a team');
SELECT t.gives(2, format('SELECT create_academy_team(%L, ''test u13s'', ''U13'', ''11-a-side'')::text', t.id(300)), 'refused', 'no two teams with one name');
SELECT t.does(2, format('SELECT create_academy_team(%L, ''Test U15s'', ''U15'', ''11-a-side'')', t.id(300)), 'the administrator makes a team');
SELECT t.gives(1, format('SELECT runs::text FROM academy_teams(%L) WHERE team_name = ''Test U15s''', t.id(300)), 'true', 'which the head runs at once');
SELECT t.gives(1, format('SELECT string_agg(team_name, '','') FROM academy_teams(%L)', t.id(300)), 'Test U12s,Test U13s,Test U14s,Test U15s', 'youngest first');
SELECT t.does(1, format('SELECT set_team_staff_member((SELECT team_id FROM academy_teams(%L) WHERE team_name = ''Test U15s''), %L, ''team_coach'')', t.id(300), t.id(3)), 'a coach from another squad is given it');
SELECT t.gives(1, format('SELECT set_team_staff_member(%L, %L, ''team_coach'')::text', t.id(212), t.id(9)), 'refused', 'a stranger is not');
SELECT t.does(4, format('SELECT set_team_staff_member(%L, %L, ''team_manager'')', t.id(214), t.id(2)), 'the administrator becomes a team''s own manager');
SELECT t.gives(2, format('SELECT (NOT through_academy)::text FROM user_teams WHERE team_id = %L', t.id(214)), 'true', 'with one place there, their own');
SELECT t.gives(2, 'SELECT count(*)::text FROM player_medical', '0', 'and still reads nothing about another squad');
SELECT t.does(4, format('SELECT remove_team_staff_member(%L, %L)', t.id(214), t.id(2)), 'and stops being it');
SELECT t.gives(2, format('SELECT through_academy::text FROM user_teams WHERE team_id = %L', t.id(214)), 'true', 'and keeps the academy''s place');
SELECT t.gives(1, format('SELECT remove_team_staff_member(%L, %L)::text', t.id(214), t.id(4)), 'refused', 'a team keeps a manager of its own');
INSERT INTO user_academies (user_id, academy_id, role) VALUES (t.id(9), t.id(300), 'academy_admin');
SELECT t.gives(9, 'SELECT count(*)::text FROM user_teams', '4', 'a new administrator gets every squad');
UPDATE user_academies SET ends_on = current_date - 1 WHERE user_id = t.id(9);
SELECT t.gives(9, 'SELECT count(*)::text FROM user_teams', '0', 'and loses them when the role ends');
INSERT INTO academy_squads VALUES (t.id(290), t.id(300)); SELECT t.gives(1, format('SELECT runs_team(%L)::text', t.id(290)), 'true', 'a team added is run');
DELETE FROM academy_squads WHERE team_id = t.id(290); SELECT t.gives(1, format('SELECT runs_team(%L)::text', t.id(290)), 'false', 'and taken out is not');

-- Fixtures ---------------------------------------------------------------------
CREATE TEMP TABLE f AS SELECT current_date + 10 AS d; GRANT SELECT ON f TO authenticated;
SELECT t.gives(1, format('SELECT add_academy_fixtures(%L, jsonb_build_array(jsonb_build_object(''teamId'', %L::text, ''type'', ''fixture'', ''title'', ''vs Reds'', ''opponent'', ''Reds'', ''date'', (SELECT d FROM f), ''startTime'', ''10:30'', ''home'', true), jsonb_build_object(''teamId'', %L::text, ''type'', ''fixture'', ''title'', ''vs Blues'', ''opponent'', ''Blues'', ''date'', (SELECT d FROM f), ''startTime'', ''11:00'')))->>''known''', t.id(300), t.id(213), t.id(214)), '0', 'the head adds two');
SELECT t.gives(1, format('SELECT add_academy_fixtures(%L, jsonb_build_array(jsonb_build_object(''teamId'', %L::text, ''type'', ''fixture'', ''title'', ''vs reds'', ''opponent'', ''reds'', ''date'', (SELECT d FROM f))))->>''known''', t.id(300), t.id(213)), '1', 'the same one again is left alone');
SELECT t.gives(3, format('SELECT add_academy_fixtures(%L, jsonb_build_array(jsonb_build_object(''teamId'', %L::text, ''type'', ''fixture'', ''title'', ''x'', ''date'', (SELECT d FROM f))))::text', t.id(300), t.id(214)), 'refused', 'a coach adds none for another squad');
SELECT t.gives(3, format('SELECT jsonb_array_length(add_academy_fixtures(%L, jsonb_build_array(jsonb_build_object(''teamId'', %L::text, ''type'', ''training'', ''title'', ''Training'', ''date'', (SELECT d - 1 FROM f), ''startTime'', ''18:00'')))->''asked'')::text', t.id(300), t.id(213)), '1', 'and does for their own, telling the family');
SELECT t.gives(8, format('SELECT count(*)::text FROM academy_fixtures(%L, current_date, current_date + 30)', t.id(300)), '3', 'the physio sees when everyone plays');
SELECT t.gives(3, format('SELECT count(*)::text FROM academy_fixtures(%L, current_date, current_date + 30)', t.id(300)), '2', 'a coach their own');
SELECT t.gives(9, format('SELECT count(*)::text FROM academy_fixtures(%L, current_date, current_date + 30)', t.id(300)), '0', 'a stranger none');
CREATE TEMP TABLE ev AS SELECT (SELECT id FROM events WHERE opponent = 'Reds') AS reds, (SELECT id FROM events WHERE opponent = 'Blues') AS blues; GRANT SELECT ON ev TO authenticated;
SELECT t.gives(5, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT reds FROM ev), (SELECT blues FROM ev)])', '1', 'a family is asked to its own squad''s');
SELECT t.gives(1, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT reds FROM ev), (SELECT blues FROM ev)])', '0', 'and the head is not asked to every match');

-- Other squads and call-ups ------------------------------------------------------
SELECT t.gives(4, format('SELECT set_other_squad(%L, %L, true)::text', t.id(1130), t.id(214)), 'refused', 'only the head makes a player available');
SELECT t.gives(1, format('SELECT set_other_squad(%L, %L, true)::text', t.id(1130), t.id(290)), 'refused', 'and only inside the academy');
SELECT t.gives(4, 'SELECT count(*)::text FROM call_up_choices((SELECT blues FROM ev))', '7', 'a coach can ask for anyone in the other squads');
SELECT t.gives(3, 'SELECT count(*)::text FROM call_up_choices((SELECT blues FROM ev))', '0', 'and not for somebody else''s match');
SELECT t.gives(4, format('SELECT jsonb_array_length(commitments)::text FROM call_up_choices((SELECT blues FROM ev)) WHERE player_id = %L', t.id(1130)), '2', 'and is told what else they have on');
SELECT t.gives(4, format('SELECT status FROM call_up(%L, (SELECT blues FROM ev), NULL, ''Short of defenders'')', t.id(1130)), 'asked', 'asking waits for the main coach');
SELECT t.gives(5, 'SELECT count(*)::text FROM events WHERE id = (SELECT blues FROM ev)', '0', 'the family is not told yet');
SELECT t.gives(4, format('SELECT count(*)::text FROM academy_call_ups(%L) WHERE may_answer', t.id(300)), '0', 'the one who asked cannot agree');
SELECT t.gives(4, 'SELECT answer_call_up((SELECT id FROM call_ups_for((SELECT blues FROM ev))), true)::text', 'refused', 'not even directly');
SELECT t.gives(3, format('SELECT count(*)::text FROM academy_call_ups(%L) WHERE may_answer', t.id(300)), '1', 'the main coach can');
SELECT t.does(3, format('SELECT answer_call_up((SELECT id FROM academy_call_ups(%L) WHERE may_answer), true)', t.id(300)), 'and does');
SELECT t.gives(5, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT blues FROM ev)])', '1', 'now the family is asked');
CREATE FUNCTION t.queued() RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT COALESCE(string_agg(notification_data->>'title' || ': ' || split_part(notification_data->>'body', ',', 1), ', '), 'none') FROM scheduled_notifications WHERE notification_type = 'event_created' AND event_id = (SELECT blues FROM ev) $$;
SELECT t.gives(5, 'SELECT t.queued()', 'Called up to Test U14s: v Blues', 'an alert is queued for them');
SELECT t.gives(5, 'SELECT team_name FROM my_other_squads() WHERE event_id = (SELECT blues FROM ev)', 'Test U14s', 'and told which squad');
SELECT t.gives(5, 'SELECT count(*)::text FROM events WHERE team_id = ' || quote_literal(t.id(214)), '1', 'and sees that one match only');
SELECT t.gives(5, 'SELECT count(*)::text FROM players WHERE team_id = ' || quote_literal(t.id(214)), '0', 'and none of the other children');
SELECT t.gives(6, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT blues FROM ev)])', '1', 'the 14s are still asked');
SELECT t.gives(4, 'SELECT count(*)::text FROM squad_for(' || quote_literal(t.id(214)) || ', (SELECT blues FROM ev)) WHERE pickable', '4', 'the coach picks from four');
SELECT t.gives(4, format('SELECT name FROM players WHERE id = %L', t.id(1130)), 'Player 130 Surname', 'and reads the name');
SELECT t.gives(4, 'SELECT medical FROM call_ups_for((SELECT blues FROM ev))', 'Asthma', 'and what keeps them safe that day');
SELECT t.gives(2, 'SELECT COALESCE(medical, ''none'') FROM call_ups_for((SELECT blues FROM ev))', 'none', 'which an administrator does not');
SELECT t.gives(4, format('SELECT count(*)::text FROM player_medical WHERE player_id = %L', t.id(1130)), '0', 'nor the record itself');
SELECT t.gives(4, format('SELECT count(*)::text FROM player_details(ARRAY[%L]::uuid[])', t.id(1130)), '0', 'nor the birthday or comments');
SELECT t.gives(4, format('SELECT coaches_academy_player(%L)::text', t.id(1130)), 'false', 'nor the reviews');
SELECT t.gives(4, format('UPDATE players SET squad_number = 77 WHERE id = %L RETURNING id::text', t.id(1130)), NULL, 'nor change them');
SELECT t.does(4, 'SELECT end_call_up((SELECT id FROM call_ups_for((SELECT blues FROM ev))))', 'the borrowing coach calls it off');
SELECT t.gives(5, 'SELECT t.queued()', 'none', 'and with it the alert');
SELECT t.gives(5, 'SELECT count(*)::text FROM events WHERE id = (SELECT blues FROM ev)', '0', 'and it leaves the family''s calendar');
SELECT t.gives(6, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT blues FROM ev)])', '1', 'and nobody else''s');
SELECT t.does(1, format('SELECT set_other_squad(%L, %L, true, current_date + 60)', t.id(1130), t.id(214)), 'the head makes the player available');
SELECT t.gives(5, 'SELECT count(*)::text FROM my_other_squads()', '1', 'which the family can see');
SELECT t.gives(4, format('SELECT status FROM call_up(%L, (SELECT blues FROM ev))', t.id(1130)), 'agreed', 'and now nobody needs to ask');
SELECT t.gives(3, format('SELECT status FROM call_up(%L, (SELECT blues FROM ev))', t.id(1131)), 'refused', 'nobody calls up to a match they do not run');
SELECT t.gives(3, format('SELECT status FROM call_up(%L, (SELECT reds FROM ev))', t.id(1141)), 'refused: call_up_play_down', 'no playing down without approval in Scotland');
INSERT INTO academy_play_down (player_id, status, submitted_on, approved_on) VALUES (t.id(1141), 'approved', current_date - 5, current_date - 1);
SELECT t.gives(3, format('SELECT status FROM call_up(%L, (SELECT reds FROM ev))', t.id(1141)), 'asked', 'with it, the coach is asked');
SELECT t.gives(3, format('SELECT approval_missing::text FROM call_up_choices((SELECT reds FROM ev)) WHERE player_id = %L', t.id(1142)), 'true', 'and is told who needs it');
SELECT t.gives(3, format('SELECT approval_missing::text FROM call_up_choices((SELECT reds FROM ev)) WHERE player_id = %L', t.id(1120)), 'false', 'but not to play up');
INSERT INTO events (id, team_id, title, event_type, date, opponent) VALUES (t.id(500), t.id(212), 'vs Greens', 'fixture', current_date + 12, 'Greens');
SELECT t.gives(1, format('SELECT status FROM call_up(%L, %L)', t.id(1213), t.id(500)), 'agreed', 'somebody young enough for the squad is not playing down');
UPDATE academy_rulebooks SET play_down_by = NULL WHERE framework = 'cas';
SELECT t.gives(3, format('SELECT approval_missing::text FROM call_up_choices((SELECT reds FROM ev)) WHERE player_id = %L', t.id(1142)), 'false', 'a nation without the rule has no block');
UPDATE academy_rulebooks SET play_down_by = 'The Scottish FA' WHERE framework = 'cas';
INSERT INTO event_player_stats (event_id, player_id, minutes_played, position) SELECT blues, t.id(1130), 40, 'CM' FROM ev;
UPDATE events SET date = current_date - 1 FROM ev WHERE events.id = ev.blues;
SELECT t.gives(4, format('SELECT end_call_up((SELECT id FROM call_ups_for((SELECT blues FROM ev)) WHERE player_id = %L))::text', t.id(1130)), 'refused: call_up_played', 'a match played is not called off');
SELECT t.gives(1, format('SELECT (minutes || '' '' || other_team_matches) FROM academy_playing_time(%L, current_date - 30) WHERE player_id = %L', t.id(300), t.id(1130)), '40 1', 'the minutes count for the player');
INSERT INTO session_care (event_id, headers_each) SELECT blues, 10 FROM ev;
SELECT t.gives(3, format('SELECT count(*)::text FROM heading_elsewhere((SELECT reds FROM ev)) WHERE player_id = %L', t.id(1130)), '1', 'and so does heading');
UPDATE events SET date = current_date + 10 FROM ev WHERE events.id = ev.blues;
-- A trip
INSERT INTO team_trips (id, team_id, name, destination, starts_on, ends_on, status) VALUES (t.id(600), t.id(214), 'Camp', 'Perth', current_date + 40, current_date + 42, 'draft');
SELECT t.gives(4, format('INSERT INTO team_trip_players (trip_id, player_id) VALUES (%L, %L) RETURNING ''in''', t.id(600), t.id(1131)), 'refused', 'a trip takes nobody from another squad unasked');
SELECT t.gives(4, format('SELECT status FROM call_up(%L, NULL, %L)', t.id(1131), t.id(600)), 'asked', 'but can ask');
SELECT t.does(3, format('SELECT answer_call_up((SELECT id FROM academy_call_ups(%L) WHERE may_answer AND trip_id IS NOT NULL), true)', t.id(300)), 'and be told yes');
SELECT t.gives(4, format('SELECT count(*)::text FROM trip_squad(%L, %L)', t.id(214), t.id(600)), '4', 'which adds them to the choice');

-- The end of the year ------------------------------------------------------------
SELECT t.gives(3, format('SELECT start_year_move(%L)::text', t.id(300)), 'refused', 'a coach moves nobody');
SELECT t.gives(3, format('SELECT COALESCE(read_year_move(%L)::text, ''nothing'')', t.id(300)), 'nothing', 'or sees who is moving');
INSERT INTO event_invitations (event_id, user_id, invitee_type, player_id) SELECT reds, up.user_id, 'player', p.id FROM ev, players p LEFT JOIN user_players up ON up.player_id = p.id WHERE p.team_id = t.id(213) ON CONFLICT DO NOTHING;
CREATE TEMP TABLE before AS SELECT id, team_id, squad_number, status FROM players; CREATE TEMP TABLE before_places AS SELECT user_id, team_id, role, through_academy FROM user_teams; GRANT SELECT ON before TO authenticated;
SELECT t.does(1, format('SELECT start_year_move(%L)', t.id(300)), 'the head starts one');
CREATE FUNCTION t.mv() RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$ SELECT id FROM academy_year_moves WHERE academy_id = t.id(300) ORDER BY created_at DESC LIMIT 1 $$;
CREATE FUNCTION t.plan(p int) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT y.what || COALESCE(' ' || x.name, '') FROM academy_year_move_players y LEFT JOIN teams x ON x.id = y.to_team_id WHERE y.move_id = t.mv() AND y.player_id = t.id(p) $$;
SELECT t.gives(1, 'SELECT t.plan(1120)', 'move Test U13s', 'a 12 is suggested for the 13s');
SELECT t.gives(1, 'SELECT t.plan(1140)', 'move Test U15s', 'a 14 for the 15s');
SELECT t.gives(1, 'SELECT t.plan(1213)', 'stay', 'somebody already playing up stays with their own year');
SELECT t.does(1, format('SELECT decide_year_move(t.mv(), ARRAY[%L]::uuid[], ''leave'')', t.id(1142)), 'one is leaving');
SELECT t.does(1, format('SELECT decide_year_move(t.mv(), ARRAY[%L]::uuid[], ''move'', %L)', t.id(1122), t.id(214)), 'one goes up two');
SELECT t.gives(1, format('SELECT decide_year_move(t.mv(), ARRAY[%L]::uuid[], ''move'', %L)::text', t.id(1122), t.id(290)), 'refused', 'nobody goes outside the academy');
SELECT t.gives(1, 'SELECT confirm_year_move(t.mv())', 'set', 'confirmed for a later day');
SELECT t.gives(5, format('SELECT team_id::text FROM players WHERE id = %L', t.id(1130)), t.id(213)::text, 'nothing moves before it');
UPDATE academy_year_moves SET moves_on = current_date WHERE id = t.mv();
SELECT run_due_year_moves();
SELECT t.gives(1, format('SELECT string_agg(name || '':'' || squad_number, '','' ORDER BY name) FROM players WHERE team_id = %L AND status = ''active''', t.id(213)), 'Player 120 Surname:1,Player 121 Surname:2,Young One:9', 'the 13s are last year''s 12s, and the one who stayed');
SELECT t.gives(1, format('SELECT string_agg(name, '','' ORDER BY name) FROM players WHERE team_id = %L AND status = ''active''', t.id(214)), 'Player 122 Surname,Player 130 Surname,Player 131 Surname,Player 132 Surname', 'the 14s are last year''s 13s, and one who jumped');
SELECT t.gives(1, 'SELECT count(*)::text FROM (SELECT team_id, squad_number FROM players GROUP BY 1, 2 HAVING count(*) > 1) x', '0', 'every number is worn once');
SELECT t.gives(5, 'SELECT string_agg(team_id::text, '','') FROM user_teams', t.id(214)::text, 'the family followed');
SELECT t.gives(5, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT reds FROM ev), (SELECT blues FROM ev)])', '1', 'and is asked to the new squad''s matches only');
SELECT t.gives(3, 'SELECT count(*)::text FROM call_ups_for((SELECT reds FROM ev))', '0', 'a call-up still waiting is dropped');
SELECT t.gives(1, format('SELECT count(*)::text FROM event_invitations WHERE event_id = (SELECT reds FROM ev) AND player_id = %L', t.id(1120)), '1', 'a match that asked everyone asks the newcomers');
SELECT t.gives(3, format('SELECT name FROM players WHERE id = %L', t.id(1130)), 'Player 130 Surname', 'the old coach still has names for old results');
SELECT t.gives(3, format('SELECT count(*)::text FROM player_medical WHERE player_id = %L', t.id(1130)), '0', 'and nothing more');
SELECT t.gives(1, format('SELECT status || '' '' || COALESCE((read_year_move(%L)->''last''->>''moved''), ''?'') FROM players WHERE id = %L', t.id(300), t.id(1142)), 'left 8', 'the leaver has left');
SELECT t.gives(3, 'SELECT undo_year_move(t.mv())::text', 'refused', 'a coach cannot undo it');
SELECT t.does(1, 'SELECT undo_year_move(t.mv())', 'the head can');
SELECT t.gives(1, 'SELECT count(*)::text FROM before b JOIN players p USING (id) WHERE (p.team_id, p.squad_number, p.status) IS DISTINCT FROM (b.team_id, b.squad_number, b.status)', '0', 'everyone is back with their own number');
DO $$ BEGIN IF EXISTS ((SELECT * FROM before_places EXCEPT SELECT user_id, team_id, role, through_academy FROM user_teams) UNION ALL (SELECT user_id, team_id, role, through_academy FROM user_teams EXCEPT SELECT * FROM before_places)) THEN RAISE EXCEPTION 'a family is not back where it was'; END IF; END $$;
SELECT t.gives(5, 'SELECT count(*)::text FROM events_asking_me(ARRAY[(SELECT reds FROM ev)])', '1', 'and asked to their old matches again');
SELECT t.gives(1, 'SELECT undo_year_move(t.mv())::text', 'refused', 'once');
-- Up to the club's own teams -----------------------------------------------------
-- 11 head, 12 administrator, 13 coach of the 16s, 14 first-team manager, 15 parent, 16 coach of another club team, 17 system administrator, 18 first-team manager at another club
INSERT INTO auth.users (id, email) SELECT t.id(n), 'p' || n || '@example.test' FROM generate_series(11, 18) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@example.test', CASE WHEN n = 17 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(11, 18) n ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, roles = EXCLUDED.roles;
SET session_replication_role = replica; INSERT INTO clubs (id, name, user_group_tier) VALUES (t.id(800), 'Up FC', 'amateur_professional'), (t.id(801), 'Elsewhere FC', 'amateur_professional'); SET session_replication_role = origin;
INSERT INTO teams (id, name, age_group, season_start, season_end, game_format, club_id) SELECT t.id(n), nm, ag, current_date - 30, current_date + 300, '11-a-side', t.id(c)
  FROM (VALUES (813, 'Up U13s', 'U13', 800), (816, 'Up U16s', 'U16', 800), (820, 'First Team', 'Senior', 800), (821, 'Community 2010s', '2010s', 800), (822, 'Sunday U15s', 'U15', 800), (830, 'Their First Team', 'Senior', 801)) v(n, nm, ag, c);
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(850), 'Up Academy', t.id(800), 'cas');
INSERT INTO user_academies (user_id, academy_id, role) VALUES (t.id(11), t.id(850), 'head_of_academy'), (t.id(12), t.id(850), 'academy_admin');
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(13), t.id(816), 'team_coach'), (t.id(14), t.id(820), 'team_manager'), (t.id(15), t.id(816), 'team_parent'), (t.id(16), t.id(821), 'team_manager'), (t.id(18), t.id(830), 'team_manager');
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(813), t.id(850)), (t.id(816), t.id(850));
-- 8161 and 8162 are 16s, 8163 plays there at 15, 8131 is a 13; 8201 is the first team's own.
INSERT INTO players (id, team_id, name, squad_number, type, date_of_birth) SELECT t.id(n), t.id(tm), nm, sq, 'outfield', make_date((SELECT y FROM season) - age + 1, 5, 1)
  FROM (VALUES (8161, 816, 'Older One', 1, 16), (8162, 816, 'Older Two', 2, 16), (8163, 816, 'Younger Three', 3, 15), (8131, 813, 'Little One', 1, 13), (8201, 820, 'Senior One', 1, 25)) v(n, tm, nm, sq, age);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(15), t.id(8161), 'parent');
INSERT INTO player_medical (player_id, conditions) VALUES (t.id(8161), 'Asthma') ON CONFLICT (player_id) DO UPDATE SET conditions = 'Asthma';
INSERT INTO events (id, team_id, title, date, event_type, opponent, start_time) VALUES (t.id(870), t.id(820), 'Match', current_date + 5, 'match', 'Rovers', '15:00'), (t.id(871), t.id(820), 'Training', current_date + 3, 'training', NULL, '19:00'),
  (t.id(872), t.id(821), 'Match', current_date + 5, 'match', 'City', '11:00'), (t.id(873), t.id(816), 'Match', current_date + 5, 'match', 'Town', '15:00'), (t.id(874), t.id(822), 'Match', current_date + 5, 'match', 'Town', '15:00');

SELECT t.gives(14, format('SELECT count(*)::text FROM call_up_choices(%L)', t.id(870)), '0', 'closed: the first team learns of nobody');
SELECT t.gives(14, format('SELECT status FROM call_up(%L, %L)', t.id(8161), t.id(870)), 'refused: call_up_other_academy', 'and calls up nobody');
SELECT t.gives(14, 'SELECT count(*)::text FROM my_pathway_teams()', '0', 'and is offered nothing');
SELECT t.gives(w, format('SELECT set_pathway_team(%L, %L, true, 16)::text', t.id(850), t.id(820)), 'refused: not_allowed', 'person ' || w || ' cannot open the way') FROM unnest(ARRAY[13, 14, 15, 16, 17, 18]) w;
SELECT t.gives(11, format('SELECT set_pathway_team(%L, %L, true, 16)::text', t.id(850), t.id(830)), 'refused: squad_not_in_club', 'not to another club');
SELECT t.gives(11, format('SELECT set_pathway_team(%L, %L, true, 16)::text', t.id(850), t.id(816)), 'refused: pathway_own_squad', 'nor to a squad of the academy');
SELECT t.does(11, format('SELECT set_pathway_team(%L, %L, true, 16)', t.id(850), t.id(820)), 'the head opens it to the first team');
SELECT t.gives(w, format('SELECT string_agg(team_name || '' '' || youngest || '' '' || array_to_string(coaches, ''+''), '','') FROM academy_pathway_list(%L)', t.id(850)), 'First Team 16 Person 14', 'person ' || w || ' sees it') FROM unnest(ARRAY[11, 12, 13]) w;
SELECT t.gives(w, format('SELECT count(*)::text FROM academy_pathway_list(%L)', t.id(850)), '0', 'person ' || w || ' does not') FROM unnest(ARRAY[14, 15, 16, 18]) w;
SELECT t.gives(14, 'SELECT academy_name || '' '' || youngest FROM my_pathway_teams()', 'Up Academy 16', 'the first-team manager is told');
SELECT t.gives(16, 'SELECT count(*)::text FROM my_pathway_teams()', '0', 'another club team''s is not');
SELECT t.gives(14, 'SELECT count(*)::text FROM academy_pathway_teams', 'refused', 'nobody reads the table itself');

SELECT t.gives(14, format('SELECT string_agg(player_name, '','') FROM call_up_choices(%L)', t.id(870)), 'Older One,Older Two', 'old enough players only, wherever they play');
SELECT t.gives(14, format('SELECT jsonb_array_length(commitments)::text FROM call_up_choices(%L) WHERE player_id = %L', t.id(870), t.id(8161)), '1', 'with what clashes');
SELECT t.gives(16, format('SELECT count(*)::text FROM call_up_choices(%L)', t.id(870)), '0', 'not for somebody else''s match');
SELECT t.gives(16, format('SELECT count(*)::text FROM call_up_choices(%L)', t.id(872)), '0', 'a club team without a way learns of nobody');
SELECT t.gives(14, format('SELECT status FROM call_up(%L, %L)', t.id(n), t.id(870)), 'refused: call_up_other_academy', 'too young: ' || n) FROM unnest(ARRAY[8163, 8131]) n;
SELECT t.gives(13, format('SELECT count(*)::text FROM call_up_choices(%L) WHERE team_name = ''First Team''', t.id(873)), '0', 'it goes one way');
SELECT t.gives(13, format('SELECT status FROM call_up(%L, %L)', t.id(8201), t.id(873)), 'refused: call_up_other_academy', 'the academy cannot call up a first-team player');

SELECT t.gives(14, format('SELECT status FROM call_up(%L, %L, NULL, ''Two injured'')', t.id(8161), t.id(870)), 'asked', 'the first team asks');
SELECT t.gives(15, format('SELECT count(*)::text FROM events WHERE id = %L', t.id(870)), '0', 'the family is not asked yet');
SELECT t.gives(13, format('SELECT may_answer::text FROM academy_call_ups(%L) WHERE player_id = %L', t.id(850), t.id(8161)), 'false', 'the squad''s coach sees it and cannot agree');
SELECT t.gives(13, format('SELECT answer_call_up((SELECT id FROM academy_call_ups(%L) WHERE player_id = %L), true)::text', t.id(850), t.id(8161)), 'refused: not_allowed', 'not even directly');
SELECT t.gives(14, format('SELECT answer_call_up((SELECT id FROM call_ups_for(%L)), true)::text', t.id(870)), 'refused: not_allowed', 'nor can the one who asked');
SELECT t.gives(w, format('SELECT may_answer::text FROM academy_call_ups(%L) WHERE player_id = %L', t.id(850), t.id(8161)), 'true', 'person ' || w || ' can') FROM unnest(ARRAY[11, 12]) w;
SELECT t.does(11, format('SELECT answer_call_up((SELECT id FROM academy_call_ups(%L) WHERE player_id = %L), true, ''Enjoy it'')', t.id(850), t.id(8161)), 'the head agrees');
SELECT t.gives(15, format('SELECT count(*)::text FROM events WHERE id = %L', t.id(870)), '1', 'the family sees the match');
SELECT t.gives(15, 'SELECT team_name FROM my_other_squads()', 'First Team', 'and who it is with');
SELECT t.gives(15, format('SELECT count(*)::text FROM events_asking_me(ARRAY[%L]::uuid[])', t.id(870)), '1', 'and is asked if they are going');
SELECT t.gives(14, format('SELECT pickable || '' '' || from_team FROM squad_for(%L, %L) WHERE player_id = %L', t.id(820), t.id(870), t.id(8161)), 'true Up U16s', 'they can be picked');
SELECT t.gives(14, format('SELECT medical FROM call_ups_for(%L)', t.id(870)), 'Asthma', 'with what keeps them safe that day');
SELECT t.gives(14, format('SELECT count(*)::text FROM academy_goals WHERE player_id = %L', t.id(8161)), '0', 'and nothing of their academy record');
SELECT t.gives(14, format('SELECT count(*)::text FROM academy_players(%L)', t.id(850)), '0', 'nor the academy''s list');
SELECT t.gives(13, format('SELECT (team_id = %L)::text FROM players WHERE id = %L', t.id(816), t.id(8161)), 'true', 'their main squad is the same');
SELECT t.does(13, format('SELECT end_call_up((SELECT id FROM academy_call_ups(%L) WHERE player_id = %L))', t.id(850), t.id(8161)), 'their own coach can call it off');
SELECT t.gives(15, format('SELECT count(*)::text FROM events WHERE id = %L', t.id(870)), '0', 'and it leaves the family''s calendar');

SELECT t.gives(13, format('SELECT set_other_squad(%L, %L, true)::text', t.id(8162), t.id(820)), 'refused: not_allowed', 'a coach cannot make a player available upstairs');
SELECT t.gives(11, format('SELECT set_other_squad(%L, %L, true)::text', t.id(8163), t.id(820)), 'refused: call_up_other_academy', 'nor the head somebody too young');
SELECT t.does(11, format('SELECT set_other_squad(%L, %L, true)', t.id(8162), t.id(820)), 'the head makes one available');
SELECT t.gives(11, format('SELECT team_name FROM academy_other_squads(%L)', t.id(850)), 'First Team', 'which is listed');
SELECT t.gives(14, format('SELECT status FROM call_up(%L, %L)', t.id(8162), t.id(871)), 'agreed', 'and then nobody needs to ask');
SELECT t.gives(14, format('SELECT status FROM call_up(%L, %L)', t.id(8161), t.id(871)), 'asked', 'the others are still asked for');
SELECT t.does(11, format('SELECT set_pathway_team(%L, %L, true, 15)', t.id(850), t.id(820)), 'the age can be changed');
SELECT t.gives(14, format('SELECT count(*)::text FROM call_up_choices(%L)', t.id(870)), '3', 'and brings in the next year');
SELECT t.does(12, format('SELECT set_pathway_team(%L, %L, true, 13)', t.id(850), t.id(822)), 'the administrator opens one to a team with an age of its own');
SELECT t.gives(17, format('SELECT string_agg(player_name, '','') FROM call_up_choices(%L)', t.id(874)), 'Little One,Younger Three', 'which takes nobody older than itself');
SELECT t.does(11, format('SELECT set_pathway_team(%L, %L, false)', t.id(850), t.id(820)), 'the head closes it');
SELECT t.gives(14, format('SELECT count(*)::text FROM call_up_choices(%L)', t.id(870)), '0', 'and the first team learns of nobody again');
SELECT t.gives(14, format('SELECT string_agg(player_name || '' '' || status, '','') FROM call_ups_for(%L)', t.id(871)), 'Older Two agreed', 'what was agreed stands and what was asked for goes');
SELECT t.gives(11, format('SELECT count(*)::text FROM academy_other_squads(%L)', t.id(850)), '0', 'and nobody is left available to it');

SELECT count(*) || ' squad checks passed' FROM t.passed;
ROLLBACK;
