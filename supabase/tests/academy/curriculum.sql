-- Follows 20270115090000_curriculum_checks_and_views.sql, with an academy of its own.
-- 701 head, 702 administrator, 703 coach of squad A by role, 704 coach of squad B by team, 705 physio, 706 scout, 707 parent of A's player, 708 second coach of A who is also a parent there,
-- 709 stranger, 710 system administrator, 711 head of another academy, 712 a third coach of A, 713 scout who also coaches A
TRUNCATE t.passed;
INSERT INTO auth.users (id) SELECT t.id(n) FROM generate_series(701, 713) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', CASE WHEN n = 710 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(701, 713) n;
INSERT INTO clubs (id, name) VALUES (t.id(720), 'Views FC'), (t.id(721), 'Other FC');
INSERT INTO teams (id, club_id, name) VALUES (t.id(730), t.id(720), 'A'), (t.id(731), t.id(720), 'B'), (t.id(732), t.id(721), 'Elsewhere');
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(740), 'Views Academy', t.id(720), 'cas'), (t.id(741), 'Other Academy', t.id(721), 'eppp');
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(730), t.id(740)), (t.id(731), t.id(740)), (t.id(732), t.id(741));
INSERT INTO user_academies (user_id, academy_id, role, team_ids) VALUES (t.id(701), t.id(740), 'head_of_academy', NULL), (t.id(702), t.id(740), 'academy_admin', NULL), (t.id(703), t.id(740), 'academy_coach', ARRAY[t.id(730)]),
  (t.id(705), t.id(740), 'physio', NULL), (t.id(706), t.id(740), 'scout', NULL), (t.id(708), t.id(740), 'academy_coach', ARRAY[t.id(730)]), (t.id(711), t.id(741), 'head_of_academy', NULL), (t.id(712), t.id(740), 'academy_coach', ARRAY[t.id(730)]),
  (t.id(713), t.id(740), 'scout', NULL), (t.id(713), t.id(740), 'academy_coach', ARRAY[t.id(730)]);
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(704), t.id(731), 'team_coach');
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(750), t.id(730), 'Player One', 7), (t.id(751), t.id(731), 'Player Two', 8), (t.id(752), t.id(730), 'Player Three', 9), (t.id(753), t.id(732), 'Player Four', 9);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(707), t.id(750), 'parent'), (t.id(708), t.id(752), 'parent');
INSERT INTO events (id, team_id, title, date, event_type, start_time) VALUES (t.id(760), t.id(730), 'Training', current_date - 2, 'training', '18:00'), (t.id(761), t.id(731), 'Training', current_date - 1, 'training', NULL), (t.id(762), t.id(730), 'Cup', current_date - 1, 'fixture', NULL);

-- The curriculum
SELECT t.rows(w, format('INSERT INTO academy_curriculum (academy_id, age_group, corner, title) VALUES (%L, ''U13'', ''technical'', ''From %s'') RETURNING 1', t.id(740), w), 1, 'person ' || w || ' writes the list') FROM unnest(ARRAY[701, 702]) w;
SELECT t.gives(w, format('INSERT INTO academy_curriculum (academy_id, age_group, corner, title) VALUES (%L, ''U13'', ''technical'', ''x'') RETURNING ''in''', t.id(740)), 'error: new row violates', 'person ' || w || ' does not') FROM unnest(ARRAY[703, 704, 705, 706, 707, 709, 711]) w;
SELECT t.gives(701, format('INSERT INTO academy_curriculum (academy_id, age_group, corner, title) VALUES (%L, ''U13'', ''tactical'', '' from 701 '') RETURNING ''in''', t.id(740)), 'error: duplicate key', 'the same thing is not listed twice for an age');
SELECT t.rows(711, format('INSERT INTO academy_curriculum (academy_id, age_group, corner, title) VALUES (%L, ''U13'', ''technical'', ''Theirs'') RETURNING 1', t.id(741)), 1, 'another academy has its own');
SELECT t.rows(w, format('SELECT 1 FROM academy_curriculum WHERE academy_id = %L', t.id(740)), 2, 'person ' || w || ' reads it') FROM unnest(ARRAY[701, 702, 703, 704]) w;
SELECT t.rows(w, format('SELECT 1 FROM academy_curriculum WHERE academy_id = %L', t.id(740)), 0, 'person ' || w || ' does not read it') FROM unnest(ARRAY[705, 706, 707, 709, 711]) w;
SELECT t.gives(701, 'DELETE FROM academy_curriculum RETURNING ''gone''', 'error: permission denied', 'nothing is deleted, so old sessions keep what they covered');
SELECT t.gives(701, format('UPDATE academy_curriculum SET academy_id = %L RETURNING ''moved''', t.id(741)), 'error: permission denied', 'nor moved to another academy');
CREATE TABLE t.topic AS SELECT id, title, academy_id FROM academy_curriculum WHERE academy_id IN (t.id(740), t.id(741)); GRANT SELECT ON t.topic TO authenticated;
CREATE FUNCTION t.topic(want text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM t.topic WHERE title = want $$;

-- What a session covered
SELECT t.gives(703, format('SELECT set_session_topics(%L, ARRAY[%L, %L]::uuid[])::text', t.id(760), t.topic('From 701'), t.topic('From 702')), '', 'a coach says what a session covered');
SELECT t.gives(703, format('SELECT cardinality(topics)::text FROM academy_training_topics(%L, current_date - 7, current_date) WHERE event_id = %L', t.id(740), t.id(760)), '2', 'and sees it');
SELECT t.gives(701, format('SELECT set_session_topics(%L, ARRAY[%L]::uuid[])::text', t.id(760), t.topic('From 701')), '', 'the head corrects it');
SELECT t.gives(703, format('SELECT (topics = ARRAY[%L]::uuid[])::text FROM academy_training_topics(%L, current_date - 7, current_date) WHERE event_id = %L', t.topic('From 701'), t.id(740), t.id(760)), 'true', 'which replaces what was there');
SELECT t.gives(w, format('SELECT set_session_topics(%L, ARRAY[%L]::uuid[])::text', t.id(760), t.topic('From 701')), 'error: not_allowed', 'person ' || w || ' cannot for this squad') FROM unnest(ARRAY[704, 705, 706, 707, 709, 711]) w;
SELECT t.gives(703, format('SELECT set_session_topics(%L, ARRAY[%L]::uuid[])::text', t.id(760), t.topic('Theirs')), 'error: not_allowed', 'nothing from another academy');
SELECT t.gives(703, format('SELECT set_session_topics(%L, ARRAY[%L]::uuid[])::text', t.id(762), t.topic('From 701')), 'error: not_allowed', 'a match is not a session');
SELECT t.rows(701, format('SELECT 1 FROM academy_training_topics(%L, current_date - 7, current_date)', t.id(740)), 2, 'the head sees every squad''s sessions');
SELECT t.rows(704, format('SELECT 1 FROM academy_training_topics(%L, current_date - 7, current_date)', t.id(740)), 1, 'a coach only their own');
SELECT t.rows(w, format('SELECT 1 FROM academy_training_topics(%L, current_date - 7, current_date)', t.id(740)), 0, 'person ' || w || ' sees none') FROM unnest(ARRAY[705, 706, 707, 709, 711]) w;
SELECT t.rows(w, format('SELECT 1 FROM academy_coached_squads(%L)', t.id(740)), n, 'person ' || w || ' coaches ' || n || ' squads') FROM (VALUES (701, 2), (703, 1), (704, 1), (705, 0), (706, 0), (707, 0), (709, 0), (711, 0)) v(w, n);
SELECT t.rows(701, format('UPDATE academy_curriculum SET archived_at = now() WHERE id = %L RETURNING 1', t.topic('From 701')), 1, 'the head takes one off the list');
SELECT t.gives(703, format('SELECT set_session_topics(%L, ARRAY[%L, %L]::uuid[])::text', t.id(760), t.topic('From 701'), t.topic('From 702')), '', 'a session that had it keeps it');
SELECT t.gives(704, format('SELECT set_session_topics(%L, ARRAY[%L]::uuid[])::text', t.id(761), t.topic('From 701')), 'error: not_allowed', 'and no other session can add it');
SELECT t.gives(703, format('SELECT set_session_topics(%L, ARRAY[]::uuid[])::text', t.id(760)), '', 'a session can be cleared');
SELECT t.gives(701, 'SELECT count(*)::text FROM academy_session_topics', 'error: permission denied', 'nobody reads the table directly');

-- A goal from the curriculum
SELECT t.rows(703, format('INSERT INTO academy_goals (player_id, title, corner, topic_id) VALUES (%L, ''Turn out'', ''technical'', %L) RETURNING 1', t.id(750), t.topic('From 702')), 1, 'a goal comes from the curriculum');
SELECT t.gives(703, format('INSERT INTO academy_goals (player_id, title, corner, topic_id) VALUES (%L, ''Turn out'', ''technical'', %L) RETURNING ''in''', t.id(750), t.topic('Theirs')), 'error: not_allowed', 'but not from another academy''s');
SELECT t.gives(703, format('UPDATE academy_goals SET topic_id = %L WHERE player_id = %L RETURNING ''in''', t.topic('Theirs'), t.id(750)), 'error: not_allowed', 'nor moved to it later');
SELECT t.gives(707, format('SELECT (academy_family_plan(%L)::text LIKE ''%%From 702%%'')::text', t.id(750)), 'false', 'the family reads the goal, not the curriculum');

-- Staff checks
SELECT t.gives(701, format('SELECT save_staff_checks(%L, %L, current_date - 30, NULL, current_date - 30, current_date - 30, NULL, current_date + 10, '' UEFA C '', NULL)::text', t.id(740), t.id(703)), '', 'the head records a coach''s checks');
SELECT t.gives(702, format('SELECT save_staff_checks(%L, %L, current_date, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(701)), '', 'the administrator records the head''s');
SELECT t.gives(702, format('SELECT save_staff_checks(%L, %L, current_date, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(704)), '', 'and those of a coach who is here by team');
SELECT t.gives(701, format('SELECT save_staff_checks(%L, %L, current_date, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(701)), 'error: not_allowed', 'nobody records their own');
SELECT t.gives(701, format('SELECT save_staff_checks(%L, %L, current_date, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(709)), 'error: not_allowed', 'nor for someone who does not work here');
SELECT t.gives(701, format('SELECT save_staff_checks(%L, %L, current_date + 5, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(703)), 'error: check_in_future', 'a check has to have happened');
SELECT t.gives(w, format('SELECT save_staff_checks(%L, %L, current_date, NULL, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(703)), 'error: not_allowed', 'person ' || w || ' records none') FROM unnest(ARRAY[704, 705, 706, 707, 709, 710, 711]) w;
SELECT t.gives(701, format('SELECT licence || '' '' || updated_by_name FROM academy_staff_check_list(%L) WHERE user_id = %L', t.id(740), t.id(703)), 'UEFA C Person 701', 'what was saved, and by whom');
SELECT t.rows(w, format('SELECT 1 FROM academy_staff_check_list(%L)', t.id(740)), 8, 'person ' || w || ' sees everyone who works here') FROM unnest(ARRAY[701, 702]) w;
SELECT t.gives(w, format('SELECT string_agg(user_id::text, '','') FROM academy_staff_check_list(%L)', t.id(740)), t.id(w)::text, 'person ' || w || ' sees only their own') FROM unnest(ARRAY[703, 704, 705]) w;
SELECT t.rows(w, format('SELECT 1 FROM academy_staff_check_list(%L)', t.id(740)), 0, 'person ' || w || ' sees none') FROM unnest(ARRAY[706, 707, 709, 710, 711]) w;
SELECT t.gives(701, format('SELECT save_academy_scout(%L, %L, NULL, ''none'', current_date - 5, NULL, NULL, NULL, NULL, NULL, NULL)::text', t.id(740), t.id(713)), '', 'a scout who also coaches has a scouting check');
SELECT t.gives(701, format('SELECT (background_on = current_date - 5)::text FROM academy_staff_check_list(%L) WHERE user_id = %L', t.id(740), t.id(713)), 'true', 'which counts here too');
SELECT t.gives(701, 'SELECT count(*)::text FROM academy_staff_checks', 'error: permission denied', 'nobody reads the table directly');
SELECT t.gives(701, 'SELECT clear_old_staff_checks()::text', 'error: permission denied', 'nor runs the clearing job');
UPDATE user_academies SET ends_on = current_date - 1 WHERE user_id = t.id(703) AND academy_id = t.id(740);
SELECT clear_old_staff_checks();
SELECT t.same(string_agg(user_id::text, ','), t.id(703)::text, 'the job marks who has left, and only them') FROM academy_staff_checks WHERE left_on IS NOT NULL;
UPDATE academy_staff_checks SET left_on = current_date - 184 WHERE user_id = t.id(703);
SELECT clear_old_staff_checks();
SELECT t.same(count(*)::text, '0', 'and six months on their checks are deleted') FROM academy_staff_checks WHERE user_id = t.id(703);
UPDATE user_academies SET ends_on = NULL WHERE user_id = t.id(703);

-- Two coaches' views
INSERT INTO academy_reviews (id, player_id, due_on) VALUES (t.id(770), t.id(750), current_date + 7), (t.id(771), t.id(752), current_date + 7);
CREATE FUNCTION t.answers(x text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT jsonb_build_object('technical', x, 'tactical', 'coming', 'physical', 'not_seen', 'psychological', 'coming', 'social', 'strength')::text $$;
SELECT t.gives(703, format('SELECT give_view(%L, %L, ''First words'')::text', t.id(770), t.answers('now')), '', 'a coach gives a view');
SELECT t.gives(703, format('SELECT give_view(%L, %L, ''Better words'')::text', t.id(770), t.answers('now')), '', 'and corrects it while nobody else has given one');
SELECT t.gives(712, format('SELECT (review_views(%L) - ''given'')::text', t.id(770)), '{"views": [], "others": 1}', 'another coach is told there is one, and nothing in it');
SELECT t.gives(701, format('SELECT (review_views(%L)->''views'')::text', t.id(770)), '[]', 'so is the head');
SELECT t.gives(712, format('SELECT give_view(%L, ''{"technical": "now"}'', ''x'')::text', t.id(770)), 'error: view_incomplete', 'every part is answered');
SELECT t.gives(712, format('SELECT give_view(%L, %L, ''x'')::text', t.id(770), t.answers('7')), 'error: view_incomplete', 'in words, never a number');
SELECT t.gives(712, format('SELECT give_view(%L, %L, ''Second words'')::text', t.id(770), t.answers('strength')), '', 'the second coach gives theirs');
SELECT t.gives(w, format('SELECT string_agg(x->>''seen'', '','') FROM jsonb_array_elements(review_views(%L)->''views'') x', t.id(770)), want, 'person ' || w || ' now reads both, their own first') FROM (VALUES (703, 'Better words,Second words'), (712, 'Second words,Better words')) v(w, want);
SELECT t.gives(w, format('SELECT give_view(%L, %L, ''Changed'')::text', t.id(770), t.answers('coming')), 'error: view_given', 'person ' || w || ' can no longer change theirs') FROM unnest(ARRAY[703, 712]) w;
SELECT t.gives(w, format('SELECT review_views(%L)::text', t.id(770)), 'error: not_allowed', 'person ' || w || ' is not told') FROM unnest(ARRAY[704, 705, 706, 707, 709, 711]) w;
SELECT t.gives(w, format('SELECT give_view(%L, %L, ''x'')::text', t.id(770), t.answers('now')), 'error: not_allowed', 'person ' || w || ' gives none') FROM unnest(ARRAY[704, 705, 706, 707, 709, 711]) w;
SELECT t.gives(708, format('SELECT give_view(%L, %L, ''x'')::text', t.id(771), t.answers('now')), 'error: not_allowed', 'a coach gives none about their own child');
SELECT t.gives(708, format('SELECT review_views(%L)::text', t.id(771)), 'error: not_allowed', 'nor reads any');
SELECT t.gives(707, format('SELECT (academy_family_plan(%L)::text LIKE ''%%words%%'')::text', t.id(750)), 'false', 'the family app never shows them');
SELECT t.gives(701, 'SELECT count(*)::text FROM academy_views', 'error: permission denied', 'nobody reads the table directly');
UPDATE academy_reviews SET coach_signed_at = now(), agreed = 'x' WHERE id = t.id(770);
SELECT t.gives(701, format('SELECT jsonb_array_length(review_views(%L)->''views'')::text', t.id(770)), '2', 'once signed, the head reads both');
SELECT t.gives(701, format('SELECT give_view(%L, %L, ''x'')::text', t.id(770), t.answers('now')), 'error: review_closed', 'and nothing is added');

SELECT count(*) || ' curriculum, checks and views checks passed' FROM t.passed;
