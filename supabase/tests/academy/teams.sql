-- Follows growing.sql in the same database. 1 head, 2 coach of A by role, 3 coach of A by team, 7 parent of p1, 8 p1, 9 stranger, 11 parent of p2,
-- 14 head of another academy. 31 coaches the other club's team C; 32 is a second parent, of the academy record only.
TRUNCATE t.passed;
INSERT INTO auth.users VALUES (t.id(31)), (t.id(32));
INSERT INTO profiles VALUES (t.id(31), 'Person 31', 'p31@x.test', ARRAY[]::text[]), (t.id(32), 'Person 32', 'p32@x.test', ARRAY[]::text[]);
UPDATE players SET team_id = t.id(200), status = 'active', name = 'Jamie Kerr', date_of_birth = '2012-11-20' WHERE id = t.id(301);
INSERT INTO players (id, team_id, name, squad_number, date_of_birth) VALUES (t.id(410), t.id(202), 'jamie  kerr', 4, '2012-11-20'), (t.id(411), t.id(200), 'Jamie Kerr', 14, '2012-11-20'), (t.id(412), t.id(202), 'Rory Kerr', 5, '2014-01-01'), (t.id(413), t.id(203), 'James Kerr', 5, '2012-11-20');
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(7), t.id(410), 'parent'), (t.id(7), t.id(411), 'parent'), (t.id(7), t.id(412), 'parent'), (t.id(7), t.id(413), 'parent'), (t.id(8), t.id(410), 'self'), (t.id(32), t.id(301), 'parent');
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(31), t.id(202), 'team_coach');
UPDATE academies SET practice_enabled = true WHERE id = (SELECT id FROM t.a);
DELETE FROM event_player_stats; DELETE FROM events;
INSERT INTO events (id, team_id, opponent, date, event_type) VALUES (t.id(701), t.id(200), 'Forfar', current_date - 3, 'match'), (t.id(702), t.id(202), 'Broughty', current_date - 4, 'match'), (t.id(703), t.id(200), NULL, current_date, 'training'), (t.id(704), t.id(202), NULL, current_date - 1, 'training');
INSERT INTO event_player_stats (event_id, player_id, minutes_played, position) VALUES (t.id(701), t.id(301), 40, 'CM'), (t.id(702), t.id(410), 50, 'ST'), (t.id(702), t.id(412), 60, 'GK');

-- The same child
SELECT t.gives(7, 'SELECT string_agg(least(first_id, second_id)::text || greatest(first_id, second_id)::text, '','') FROM likely_same_children() WHERE t.id(301) IN (first_id, second_id)', t.id(301)::text || t.id(410)::text, 'the same name and birthday in another team is suggested, a squad mate is not');
SELECT t.rows(p, 'SELECT * FROM likely_same_children()', 0, 'person ' || p || ' is asked nothing') FROM unnest(ARRAY[2, 8, 9, 31, 32]) p;
SELECT t.gives(p, format('SELECT join_child_records(%L, %L)::text', t.id(301), t.id(410)), 'error: not_allowed', 'person ' || p || ' cannot join them') FROM unnest(ARRAY[1, 2, 8, 9, 11, 31, 32]) p;
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(301), t.id(411)), 'error: same_team', 'two in one squad are two children');
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(301), t.id(412)), 'error: birth_dates_differ', 'a brother is not the same child');
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(301), t.id(301)), 'error: not_allowed', 'nor is one record two');
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(301), t.id(410)), '', 'a parent joins them');
SELECT t.gives(7, 'SELECT count(DISTINCT child_id) || ''/'' || count(*) || ''/'' || bool_or(shares_time) FROM my_joined_children()', '1/2/false', 'one child, two records, nothing shared yet');
SELECT t.rows(32, 'SELECT * FROM my_joined_children()', 1, 'a parent of one record is not told of the other');
SELECT t.rows(p, 'SELECT * FROM my_joined_children()', 0, 'person ' || p || ' learns nothing') FROM unnest(ARRAY[1, 2, 9, 31]) p;
SELECT t.gives(p, 'SELECT count(*)::text FROM joined_child_records', 'error: permission denied', 'person ' || p || ' cannot read the table') FROM unnest(ARRAY[2, 7, 10]) p;
SELECT t.gives(p, format('SELECT count(*)::text FROM shared_records(%L)', t.id(301)), 'error: permission denied', 'person ' || p || ' cannot ask which records match') FROM unnest(ARRAY[2, 7, 10]) p;

-- Minutes, before and after a parent agrees
SELECT t.gives(2, format('SELECT concat_ws(''/'', matches, minutes, other_team_matches, squad_minutes) FROM academy_playing_time((SELECT id FROM t.a), current_date - 100) WHERE player_id = %L', t.id(301)), '1/40/0/40', 'before agreement the academy sees its own matches');
SELECT t.gives(p, format('SELECT share_child_time(%L, true)::text', t.id(301)), 'error: not_allowed', 'person ' || p || ' cannot agree') FROM unnest(ARRAY[2, 8, 9, 31, 32]) p;
SELECT t.gives(7, format('SELECT share_child_time(%L, true)::text', t.id(301)), '', 'a parent agrees');
SELECT t.gives(2, format('SELECT concat_ws(''/'', matches, minutes, other_team_matches, squad_matches, squad_minutes, possible_minutes) FROM academy_playing_time((SELECT id FROM t.a), current_date - 100) WHERE player_id = %L', t.id(301)), '2/90/1/1/40/40', 'the academy sees all the minutes, and its own share unchanged');
SELECT t.gives(2, format('SELECT string_agg(kind || minutes, '','' ORDER BY day) FROM academy_ball_time((SELECT id FROM t.a)) WHERE player_id = %L AND kind = ''match''', t.id(301)), 'match50,match40', 'and the time on the ball');
SELECT t.rows(2, format('SELECT 1 FROM academy_ball_time((SELECT id FROM t.a)) WHERE player_id = %L', t.id(410)), 0, 'the other record itself stays with its team');
SELECT t.gives(7, format('SELECT string_agg(x->>''what'', '','' ORDER BY x->>''what'') FROM jsonb_array_elements(academy_family_growing(%L)->''practice'') x WHERE x->>''kind'' = ''match''', t.id(301)), 'Broughty,Forfar', 'the parent sees both matches');
SELECT t.gives(32, format('SELECT string_agg(x->>''what'', '','' ORDER BY x->>''what'') FROM jsonb_array_elements(academy_family_growing(%L)->''practice'') x WHERE x->>''kind'' = ''match''', t.id(301)), 'Forfar', 'a parent of one record sees its matches only');
SELECT t.gives(31, format('SELECT academy_family_growing(%L)::text', t.id(301)), 'error: not_allowed', 'the other club''s coach still cannot open the academy''s view');
SELECT t.rows(31, 'SELECT player_id FROM academy_ball_time((SELECT id FROM t.a)) UNION ALL SELECT player_id FROM academy_playing_time((SELECT id FROM t.a), current_date - 100)', 0, 'nor its minutes');

-- Heading and warm-ups
SELECT t.gives(31, format('INSERT INTO session_care (event_id, headers_each, warm_up, warm_up_done) VALUES (%L, 5, ''plus'', true) RETURNING updated_by_name', t.id(704)), 'Person 31', 'a coach records heading practice');
SELECT t.gives(p, format('INSERT INTO session_care (event_id, headers_each) VALUES (%L, 5) RETURNING ''in''', t.id(703)), 'error: new row violates', 'person ' || p || ' cannot plan it') FROM unnest(ARRAY[7, 8, 9, 31]) p;
SELECT t.gives(3, format('INSERT INTO session_care (event_id, headers_each, updated_by_name) VALUES (%L, 5, ''Someone else'') RETURNING ''in''', t.id(703)), 'error: permission denied', 'nobody signs for someone else');
SELECT t.gives(3, format('INSERT INTO session_care (event_id, warm_up_done) VALUES (%L, true) RETURNING ''in''', t.id(703)), 'error: new row for relation "session_care" violates', 'a warm-up is named before it is done');
SELECT t.rows(3, format('INSERT INTO session_care (event_id, headers_each) VALUES (%L, 10) RETURNING 1', t.id(703)), 1, 'the squad''s own coach can');
SELECT t.rows(p, 'SELECT * FROM session_care', n, 'person ' || p || ' sees ' || n) FROM (VALUES (3, 1), (7, 2), (32, 1), (31, 1), (9, 0), (14, 0)) v(p, n);
SELECT t.gives(3, format('SELECT string_agg((player_id = %L)::text || (current_date - day), '','') FROM heading_elsewhere(%L)', t.id(301), t.id(703)), 'true1', 'a coach learns who has headed elsewhere, and when');
SELECT t.rows(p, format('SELECT * FROM heading_elsewhere(%L)', t.id(703)), 0, 'person ' || p || ' does not') FROM unnest(ARRAY[7, 9, 31, 32]) p;
SELECT t.gives(32, format('SELECT share_child_time(%L, false)::text', t.id(301)), '', 'either parent can stop it');
SELECT t.rows(3, format('SELECT * FROM heading_elsewhere(%L)', t.id(703)), 0, 'and it stops at once');
SELECT t.gives(2, format('SELECT concat_ws(''/'', matches, minutes) FROM academy_playing_time((SELECT id FROM t.a), current_date - 100) WHERE player_id = %L', t.id(301)), '1/40', 'as do the minutes');

-- A third team, and coming apart
SELECT t.gives(7, format('SELECT share_child_time(%L, true)::text', t.id(410)), '', 'agreed again');
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(413), t.id(410)), '', 'a third team, under another first name');
SELECT t.gives(7, 'SELECT count(DISTINCT child_id) || ''/'' || count(*) || ''/'' || bool_or(shares_time) FROM my_joined_children()', '1/3/false', 'the agreement is asked for again');
SELECT t.gives(7, format('SELECT join_child_records(%L, %L)::text', t.id(413), t.id(411)), 'error: same_team', 'no squad mate gets in through a third record');
SELECT t.gives(9, format('SELECT separate_child_record(%L)::text', t.id(410)), 'error: not_allowed', 'a stranger cannot separate them');
SELECT t.gives(7, format('SELECT separate_child_record(%L)::text', t.id(413)), '', 'a parent can');
SELECT t.rows(7, 'SELECT * FROM my_joined_children()', 2, 'the others stay together');
SELECT t.gives(7, format('SELECT separate_child_record(%L)::text', t.id(410)), '', 'and separate again');
DO $$ BEGIN IF EXISTS (SELECT 1 FROM joined_children) OR EXISTS (SELECT 1 FROM joined_child_records) THEN RAISE EXCEPTION 'FAILED one record left is not a joined child'; END IF; INSERT INTO t.passed VALUES ('one record left is not a joined child'); END $$;
SELECT t.gives(0, 'SELECT count(*)::text FROM my_joined_children()', 'error: permission denied', 'signed out, nothing answers');
SELECT count(*) || ' team and session checks passed' FROM t.passed;
