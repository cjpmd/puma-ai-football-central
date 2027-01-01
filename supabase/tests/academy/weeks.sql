-- Follows 20270121100000_running_the_week.sql, with an academy of its own.
-- 901 head, 902 administrator, 903 coach of A by role, 904 coach of B by team, 905 physio, 906 scout, 907 parent of A's first player, 908 the same player's other parent, 909 stranger,
-- 910 system administrator, 911 head of another academy, 912 parent of B's player
TRUNCATE t.passed;
INSERT INTO auth.users (id) SELECT t.id(n) FROM generate_series(901, 912) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', CASE WHEN n = 910 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(901, 912) n;
INSERT INTO clubs (id, name) VALUES (t.id(920), 'Weeks FC'), (t.id(921), 'Away FC');
INSERT INTO teams (id, club_id, name, age_group) VALUES (t.id(930), t.id(920), 'A', 'U13'), (t.id(931), t.id(920), 'B', 'U14'), (t.id(932), t.id(921), 'Away', 'U13');
INSERT INTO academies (id, name, club_id, framework, dpia_signed_by, dpia_signed_on) VALUES (t.id(940), 'Weeks Academy', t.id(920), 'cas', 'X', current_date), (t.id(941), 'Away Academy', t.id(921), 'cas', NULL, NULL);
UPDATE academies SET practice_enabled = true WHERE id = t.id(940);
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(930), t.id(940)), (t.id(931), t.id(940)), (t.id(932), t.id(941));
INSERT INTO user_academies (user_id, academy_id, role, team_ids) VALUES (t.id(901), t.id(940), 'head_of_academy', NULL), (t.id(902), t.id(940), 'academy_admin', NULL), (t.id(903), t.id(940), 'academy_coach', ARRAY[t.id(930)]),
  (t.id(905), t.id(940), 'physio', NULL), (t.id(906), t.id(940), 'scout', NULL), (t.id(911), t.id(941), 'head_of_academy', NULL);
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(904), t.id(931), 'team_coach');
INSERT INTO players (id, team_id, name, squad_number, date_of_birth) SELECT t.id(950 + n), t.id(930), 'Player ' || n, n + 1, DATE '2014-02-01' + n FROM generate_series(0, 5) n;
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(960), t.id(931), 'Bee', 1), (t.id(961), t.id(932), 'Other', 1);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(907), t.id(950), 'parent'), (t.id(908), t.id(950), 'parent'), (t.id(912), t.id(960), 'parent');
INSERT INTO events (id, team_id, title, date, event_type, start_time, end_time) VALUES (t.id(970), t.id(930), 'Training', current_date - 2, 'training', '18:00', '19:15'), (t.id(971), t.id(930), 'Gym', current_date - 2, 'training', '19:30', NULL),
  (t.id(972), t.id(930), 'Match', current_date - 1, 'match', NULL, NULL), (t.id(973), t.id(930), 'Training', current_date + 5, 'training', NULL, NULL), (t.id(974), t.id(931), 'Training', current_date - 1, 'training', NULL, NULL);
INSERT INTO event_availability (event_id, player_id, role, status) VALUES (t.id(970), t.id(950), 'player', 'available'), (t.id(970), t.id(951), 'player', 'unavailable');
INSERT INTO player_call_ups (player_id, event_id, status) SELECT t.id(960), t.id(970), 'agreed';
INSERT INTO academy_practice (player_id, day, kind, minutes, added_by_name) VALUES (t.id(950), current_date - 2, 'club', 60, 'By hand'), (t.id(950), current_date - 2, 'home', 20, 'Mum');
CREATE FUNCTION t.save(ev int, mins int, came int[], why text, staff int[]) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT format('SELECT save_session_register(%L, %s, %L::uuid[], %L::jsonb, %L::uuid[])::text', t.id(ev), mins, (SELECT array_agg(t.id(x)) FROM unnest(came) x), why, (SELECT array_agg(t.id(x)) FROM unnest(staff) x)) $$;

-- Who came
SELECT t.gives(903, format('SELECT jsonb_array_length(session_register(%L)->''players'')::text', t.id(970)), '7', 'the squad and the player called up');
SELECT t.gives(903, format('SELECT session_register(%L)->>''minutes''', t.id(970)), '75', 'as long as the calendar says');
SELECT t.gives(903, format('SELECT session_register(%L)->>''minutes''', t.id(971)), '90', 'or ninety minutes');
SELECT t.gives(903, format('SELECT string_agg(p->>''reply'', '','' ORDER BY p->>''name'') FROM jsonb_array_elements(session_register(%L)->''players'') p', t.id(970)), 'going,not_going', 'with their replies');
SELECT t.gives(w, format('SELECT (session_register(%L) IS NOT NULL)::text', t.id(970)), 'error: not_allowed', 'person ' || w || ' takes no register for A') FROM unnest(ARRAY[904, 905, 906, 907, 909, 911]) w;
SELECT t.gives(903, t.save(970, 75, ARRAY[950, 952, 960], jsonb_build_object(t.id(951), 'school')::text, ARRAY[901, 903]), '', 'a coach takes it');
SELECT t.gives(w, t.save(970, 75, ARRAY[950], '{}', NULL), 'error: not_allowed', 'person ' || w || ' cannot') FROM unnest(ARRAY[904, 905, 906, 907, 909, 911]) w;
SELECT t.gives(903, t.save(970, 75, ARRAY[961], '{}', NULL), 'error: not_allowed', 'nobody from elsewhere is added');
SELECT t.gives(903, t.save(970, 75, ARRAY[950], '{}', ARRAY[909]), 'error: not_allowed', 'nor a stranger as staff');
SELECT t.gives(903, t.save(972, 75, ARRAY[950], '{}', NULL), 'error: not_allowed', 'a match has no register');
SELECT t.gives(903, t.save(973, 75, ARRAY[950], '{}', NULL), 'error: register_ahead', 'nor a day to come');
SELECT t.gives(903, t.save(970, 0, ARRAY[950], '{}', NULL), 'error: new row for relation', 'it lasted some time');
SELECT t.gives(903, t.save(970, 75, ARRAY[950], jsonb_build_object(t.id(951), 'Broken leg')::text, NULL), 'error: new row for relation', 'a reason is never an injury');
SELECT t.gives(903, format('SELECT came || ''/'' || listed FROM academy_registers(%L, current_date - 7, current_date) WHERE event_id = %L', t.id(940), t.id(970)), '3/7', 'the list says how many came');
SELECT t.rows(w, format('SELECT 1 FROM academy_registers(%L, current_date - 7, current_date)', t.id(940)), 0, 'person ' || w || ' sees no registers of A') FROM unnest(ARRAY[904, 905, 907, 909, 911]) w;
SELECT t.rows(903, format('SELECT 1 FROM session_attendance(ARRAY[%L, %L]::uuid[])', t.id(970), t.id(971)), 7, 'staff read who came');
SELECT t.gives(907, format('SELECT string_agg(player_id::text || came, '','') FROM session_attendance(ARRAY[%L]::uuid[])', t.id(970)), t.id(950) || 'true', 'a parent only their own child');
SELECT t.rows(909, format('SELECT 1 FROM session_attendance(ARRAY[%L]::uuid[])', t.id(970)), 0, 'a stranger nobody');
SELECT t.gives(0, format('SELECT count(*)::text FROM session_attendance(ARRAY[%L]::uuid[])', t.id(970)), 'error: permission denied', 'nor anyone signed out');
CREATE FUNCTION t.club(p int) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT COALESCE(string_agg(minutes::text, ',' ORDER BY minutes), 'none') FROM public.academy_practice WHERE player_id = t.id(p) AND kind = 'club' $$;
SELECT t.gives(903, 'SELECT t.club(950)', '75', 'the register takes the place of what was logged by hand');
SELECT t.gives(903, t.save(971, 45, ARRAY[950, 951], '{}', ARRAY[903]), '', 'a second session that day');
SELECT t.gives(903, 'SELECT t.club(950) || '' '' || t.club(951) || '' '' || t.club(952)', '120 45 75', 'adds to the first');
SELECT t.gives(903, t.save(970, 75, ARRAY[952, 960], '{}', ARRAY[901, 903]), '', 'somebody ticked by mistake');
SELECT t.gives(903, 'SELECT t.club(950)', '45', 'loses only that session');
SELECT t.gives(903, format('SELECT count(*)::text FROM academy_ball_time(%L) WHERE player_id = %L AND kind = ''home''', t.id(940), t.id(950)), '1', 'practice at home is left alone');
SELECT t.gives(903, 'SELECT count(*)::text FROM ' || x, 'error: permission denied', 'nobody reads ' || x || ' directly') FROM unnest(ARRAY['session_registers', 'session_register_players', 'session_register_staff', 'academy_week_plans', 'academy_notices', 'academy_notice_squads', 'academy_notice_reads']) x;
SELECT t.gives(903, x, 'error: permission denied', 'nor calls its parts') FROM unnest(ARRAY[format('SELECT count_register_minutes(%L, current_date)::text', t.id(950)), format('SELECT count(*)::text FROM notice_players(%L)', t.id(950)), 'SELECT clear_old_weeks()::text']) x;

-- What each week is for
INSERT INTO academy_curriculum (id, academy_id, age_group, corner, title) VALUES (t.id(980), t.id(940), 'U13', 'technical', 'Turning'), (t.id(981), t.id(940), 'U13', 'tactical', 'Pressing'), (t.id(982), t.id(941), 'U13', 'technical', 'Theirs');
CREATE FUNCTION t.week() RETURNS date LANGUAGE sql STABLE AS $$ SELECT date_trunc('week', current_date)::date $$;
CREATE FUNCTION t.plan(team int, wk date, focus text, topics int[]) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT format('SELECT save_week_plan(%L, %L, %L, %L::uuid[])::text', t.id(team), wk, focus, (SELECT array_agg(t.id(x)) FROM unnest(topics) x)) $$;
SELECT t.gives(903, t.plan(930, t.week(), ' Playing out ', ARRAY[980, 981, 980]), '', 'a coach plans a week');
SELECT t.gives(901, format('SELECT focus || '' '' || cardinality(topics) FROM academy_weeks(%L, t.week(), t.week())', t.id(940)), 'Playing out 2', 'and the head reads it');
SELECT t.gives(w, t.plan(930, t.week(), 'Mine', NULL), 'error: not_allowed', 'person ' || w || ' plans nothing for A') FROM unnest(ARRAY[904, 905, 906, 907, 909, 911]) w;
SELECT t.rows(w, format('SELECT 1 FROM academy_weeks(%L, t.week(), t.week())', t.id(940)), 0, 'person ' || w || ' reads no plan of A') FROM unnest(ARRAY[904, 905, 907, 909, 911]) w;
SELECT t.gives(903, t.plan(930, t.week() + 1, 'x', NULL), 'error: new row for relation', 'a week starts on a Monday');
SELECT t.gives(903, t.plan(930, t.week(), 'x', ARRAY[982]), 'error: not_allowed', 'nothing from another academy');
UPDATE academy_curriculum SET archived_at = now() WHERE id = t.id(981);
SELECT t.gives(903, t.plan(930, t.week(), 'x', ARRAY[980, 981]), '', 'one taken off the list stays where it was');
SELECT t.gives(903, t.plan(930, t.week() + 7, 'x', ARRAY[981]), 'error: not_allowed', 'and is not added again');
SELECT t.gives(903, t.plan(930, t.week(), ' ', NULL), '', 'cleared');
SELECT t.rows(903, format('SELECT 1 FROM academy_weeks(%L, t.week(), t.week())', t.id(940)), 0, 'and gone');

-- Bringing in a squad
SELECT t.gives(904, format('SELECT add_squad_players(%L, %L)::text', t.id(931), '[{"name":"New  One","born":"2013-05-01","number":9},{"name":"New Two","born":"2013-06-01","number":1,"goalkeeper":true},{"name":"New Three","born":"2013-07-01"}]'),
  '{"added": 3, "known": 0}', 'a coach brings in a list');
SELECT t.gives(904, format('SELECT add_squad_players(%L, %L)::text', t.id(931), '[{"name":"new one","born":"2013-05-01"}]'), '{"added": 0, "known": 1}', 'the same child is left as they are');
CREATE FUNCTION t.squad() RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT string_agg(name || ' ' || squad_number || ' ' || type, ', ' ORDER BY squad_number) FROM public.players WHERE team_id = t.id(931) $$;
SELECT t.gives(904, 'SELECT t.squad()', 'Bee 1 outfield, New Two 2 goalkeeper, New Three 3 outfield, New One 9 outfield', 'a number that is taken becomes the next free one');
SELECT t.gives(w, format('SELECT add_squad_players(%L, %L)::text', t.id(931), '[{"name":"X","born":"2013-05-01"}]'), 'error: not_allowed', 'person ' || w || ' adds nobody to B') FROM unnest(ARRAY[903, 905, 906, 907, 909, 911, 912]) w;
SELECT t.gives(904, format('SELECT add_squad_players(%L, %L)::text', t.id(931), x), 'error: squad_list', 'refused: ' || x) FROM unnest(ARRAY['[]', '{}', '[{"name":"","born":"2013-05-01"}]', '[{"name":"X"}]', '[{"name":"X","born":"2050-05-01"}]']) x;

-- Notices
CREATE FUNCTION t.notice(audience text, squads int[], title text, agree boolean) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT format('SELECT (send_notice(%L, %L, %L::uuid[], %L, ''Words'', NULL, %L) IS NOT NULL)::text', t.id(940), audience, (SELECT array_agg(t.id(x)) FROM unnest(squads) x), title, agree) $$;
CREATE FUNCTION t.sent(want text) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT id FROM public.academy_notices WHERE title = want $$;
SELECT t.gives(901, t.notice('families', NULL, 'Everyone', false), 'true', 'the head writes to every family');
SELECT t.gives(902, t.notice('staff', NULL, 'Staff', true), 'true', 'the administrator to staff');
SELECT t.gives(903, t.notice('families', ARRAY[930], 'A only', true), 'true', 'a coach to their own squad');
SELECT t.gives(903, x, 'error: not_allowed', 'but no further') FROM unnest(ARRAY[t.notice('families', NULL, 'x', false), t.notice('families', ARRAY[930, 931], 'x', false), t.notice('staff', ARRAY[930], 'x', false), t.notice('everyone', ARRAY[930], 'x', false)]) x;
SELECT t.gives(w, t.notice('families', ARRAY[930], 'x', false), 'error: not_allowed', 'person ' || w || ' writes to nobody in A') FROM unnest(ARRAY[904, 905, 906, 907, 909, 911]) w;
SELECT t.gives(910, t.notice('families', NULL, 'x', false), 'error: not_allowed', 'running the platform is no reason to write to every family');
SELECT t.gives(901, t.notice('families', ARRAY[932], 'x', false), 'error: not_allowed', 'nobody else''s squad');
SELECT t.gives(901, format('SELECT send_notice(%L, ''families'', NULL, ''x'', ''y'', ''http://x.test'', false)::text', t.id(940)), 'error: new row for relation', 'a link is a secure one');
SELECT t.gives(w, 'SELECT COALESCE(string_agg(title, '','' ORDER BY title), ''none'') FROM my_notices()', want, 'person ' || w || ' gets ' || want)
  FROM (VALUES (907, 'A only,Everyone'), (908, 'A only,Everyone'), (912, 'Everyone'), (903, 'Staff'), (904, 'Staff'), (905, 'Staff'), (906, 'Staff'), (909, 'none'), (911, 'none')) v(w, want);
SELECT t.gives(907, format('SELECT read_notice(%L)::text', t.sent('A only')), '', 'a parent reads one');
SELECT t.gives(903, format('SELECT people || '' '' || reached || '' '' || agreed FROM notices_sent(%L)', t.id(940)), '6 1 0', 'the coach sees one of six reached, for their own notice alone');
SELECT t.gives(908, format('SELECT read_notice(%L, true)::text', t.sent('A only')), '', 'the other parent agrees');
SELECT t.gives(901, format('SELECT reached || '' '' || agreed FROM notices_sent(%L) WHERE title = ''A only''', t.id(940)), '1 1', 'still one child');
SELECT t.gives(908, format('SELECT read_notice(%L, false)::text', t.sent('A only')), '', 'opening it again');
SELECT t.gives(908, 'SELECT (agreed_at IS NOT NULL)::text FROM my_notices() WHERE title = ''A only''', 'true', 'takes nothing back');
SELECT t.gives(907, format('SELECT read_notice(%L, true)::text', t.sent('Everyone')), '', 'a notice that asks for nothing');
SELECT t.gives(907, 'SELECT (agreed_at IS NULL)::text FROM my_notices() WHERE title = ''Everyone''', 'true', 'records no agreement');
SELECT t.gives(w, format('SELECT read_notice(%L)::text', t.sent('A only')), 'error: not_allowed', 'person ' || w || ' cannot read one not sent to them') FROM unnest(ARRAY[904, 905, 909, 912]) w;
SELECT t.gives(903, format('SELECT string_agg(person_name || linked || read, '','' ORDER BY person_name) FROM notice_progress(%L) WHERE linked', t.sent('A only')), 'Player 0truetrue', 'who it has reached is a child, never which parent');
SELECT t.gives(903, format('SELECT count(*)::text FROM notice_progress(%L) WHERE NOT linked', t.sent('A only')), '5', 'and who has nobody on Origin yet');
SELECT t.rows(w, format('SELECT 1 FROM notice_progress(%L)', t.sent('A only')), 0, 'person ' || w || ' sees no progress') FROM unnest(ARRAY[904, 905, 907, 909, 910, 911]) w;
SELECT t.gives(w, format('SELECT take_down_notice(%L)::text', t.sent('Everyone')), 'error: not_allowed', 'person ' || w || ' takes nothing down') FROM unnest(ARRAY[903, 904, 907, 909, 911]) w;
SELECT t.gives(901, format('SELECT take_down_notice(%L)::text', t.sent('Everyone')), '', 'the head does');
SELECT t.gives(912, 'SELECT count(*)::text FROM my_notices()', '0', 'and it is gone');

-- The report
INSERT INTO academy_session_topics (event_id, topic_id, added_by_name) VALUES (t.id(970), t.id(980), 'x');
INSERT INTO injury_record (player_id, injury_date, body_part, injury_type, resolved_at) SELECT t.id(950 + n), current_date - 10, 'Knee', 'Sprain', CASE WHEN n = 0 THEN now() - interval '6 days' END FROM generate_series(0, 3) n;
CREATE FUNCTION t.report() RETURNS text LANGUAGE sql STABLE AS $$ SELECT format('academy_report(%L, current_date - 30, current_date + 30)', t.id(940)) $$;
SELECT t.gives(w, 'SELECT (' || t.report() || ' IS NOT NULL)::text', 'error: not_allowed', 'person ' || w || ' has no report') FROM unnest(ARRAY[903, 904, 905, 906, 907, 909, 910, 911]) w;
SELECT t.gives(902, 'SELECT concat_ws('' '', q->>''name'', q->>''players'', q->>''sessions'', q->>''registers'', q->>''came'', q->>''listed'', q->>''training_minutes'', q->>''two_staff'', q->>''matches'', q->>''topics'', q->>''covered'') FROM (SELECT ' || t.report() || '->''squads''->0 q) x',
  'A 6 2 2 4 13 120 1 1 1 1', 'squad A in numbers');
SELECT t.gives(901, 'SELECT COALESCE(' || t.report() || '->>''injuries'', ''too few'')', 'too few', 'four players injured is too few to say');
INSERT INTO injury_record (player_id, injury_date, body_part, injury_type) VALUES (t.id(954), current_date - 2, 'Head', 'Concussion');
SELECT t.gives(901, 'SELECT ' || t.report() || '->>''injuries''', '{"injuries": 5, "daysMissed": 36}', 'five is a number and days missed, and nothing else');
SELECT t.gives(901, format('SELECT academy_report(%L, current_date, current_date - 1)::text', t.id(940)), 'error: report_dates', 'the dates make sense');

SELECT count(*) || ' register, week, squad list, notice and report checks passed' FROM t.passed;
