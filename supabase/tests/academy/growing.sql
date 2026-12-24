-- Follows care.sql in the same database. 1 head, 2 coach of A by role, 3 coach of A by team, 4 physio, 5 officer, 6 scout, 7 parent of p1, 8 p1, 9 stranger,
-- 10 global admin, 11 parent of p2, 14 head of another academy, 21 education officer, 22 psychologist
TRUNCATE t.passed;
INSERT INTO auth.users VALUES (t.id(21)), (t.id(22));
INSERT INTO profiles VALUES (t.id(21), 'Person 21', 'p21@x.test', ARRAY[]::text[]), (t.id(22), 'Person 22', 'p22@x.test', ARRAY[]::text[]);
UPDATE players SET team_id = t.id(203) WHERE id NOT IN (t.id(301), t.id(302), t.id(303));
UPDATE players SET team_id = t.id(200), status = 'active', date_of_birth = '2012-11-20' WHERE id = t.id(301);
UPDATE players SET team_id = t.id(201), status = 'active', date_of_birth = '2012-02-01' WHERE id = t.id(302);
UPDATE user_academies SET ends_on = NULL WHERE user_id IN (t.id(5), t.id(2), t.id(4));
UPDATE academies SET dpia_signed_on = NULL, dpia_signed_by = NULL, growth_enabled = false, concerns_enabled = false, recovery_enabled = false, checkins_enabled = false, ai_drafts_enabled = false;
SELECT t.gives(1, 'UPDATE academies SET ' || s || ' = true WHERE id = (SELECT id FROM t.a) RETURNING ''on''', 'error: new row for relation "academies" violates check', s || ' waits for the signed assessment') FROM unnest(ARRAY['practice_enabled', 'school_enabled', 'mind_enabled']) s;
SELECT t.gives(1, 'SELECT add_academy_person((SELECT id FROM t.a), ''p21@x.test'', ''education_officer'')', 'added', 'an education officer can be added');
SELECT t.gives(1, 'SELECT add_academy_person((SELECT id FROM t.a), ''p22@x.test'', ''psychologist'')', 'added', 'a psychologist can be added');
SELECT t.rows(21, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 2, 'the education officer finds the players');
SELECT t.rows(22, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 2, 'the psychologist finds the players');
SELECT t.rows(6, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 0, 'a scout still does not');

-- Practice
SELECT t.gives(7, format('SELECT save_practice(%L, current_date, ''home'', 30)::text', t.id(301)), 'error: not_allowed', 'nothing is logged while practice is off');
UPDATE academies SET dpia_signed_on = current_date, dpia_signed_by = 'DPO', practice_enabled = true, school_enabled = true, mind_enabled = true WHERE id = (SELECT id FROM t.a);
SELECT t.gives(7, format('SELECT save_practice(%L, current_date, ''home'', 30, ''Wall passes'')::text', t.id(301)), '', 'a parent logs practice');
SELECT t.gives(8, format('SELECT save_practice(%L, current_date - 1, ''school'', 45)::text', t.id(301)), '', 'the player logs practice');
SELECT t.gives(7, format('SELECT save_practice(%L, current_date, ''club'', 90)::text', t.id(301)), 'error: not_allowed', 'a family cannot add club training');
SELECT t.gives(11, format('SELECT save_practice(%L, current_date, ''home'', 30)::text', t.id(301)), 'error: not_allowed', 'nor log for another child');
SELECT t.gives(2, format('SELECT save_practice(%L, current_date, ''home'', 30)::text', t.id(301)), 'error: not_allowed', 'a coach does not log for a family');
SELECT t.gives(7, format('SELECT save_practice(%L, current_date - 15, ''home'', 30)::text', t.id(301)), 'error: practice_day_range', 'practice goes back two weeks');
SELECT t.gives(7, format('SELECT save_practice(%L, current_date, ''home'', 300)::text', t.id(301)), '', 'a long day is allowed');
SELECT t.gives(7, format('SELECT save_practice(%L, current_date, ''home'', 300)::text', t.id(301)), 'error: practice_too_long', 'more than ten hours in a day is not');
SELECT t.gives(2, 'SELECT count(*)::text FROM academy_practice', 'error: permission denied', 'nobody reads the practice table directly');
SELECT t.gives(2, format('SELECT log_squad_training(%L, current_date - 2, 90, ARRAY[%L, %L]::uuid[])::text', t.id(200), t.id(301), t.id(302)), '1', 'a coach logs the squad, and only the squad');
SELECT t.gives(3, format('SELECT log_squad_training(%L, current_date - 2, 75, ARRAY[%L]::uuid[])::text', t.id(200), t.id(301)), '1', 'saving a session again replaces it');
SELECT t.gives(2, format('SELECT log_squad_training(%L, current_date, 90, ARRAY[%L]::uuid[])::text', t.id(201), t.id(302)), 'error: not_allowed', 'a coach does not log another squad');
SELECT t.gives(7, format('SELECT log_squad_training(%L, current_date, 90, ARRAY[%L]::uuid[])::text', t.id(200), t.id(301)), 'error: not_allowed', 'nor does a parent');
INSERT INTO events (id, team_id, opponent, date, event_type) VALUES (t.id(601), t.id(200), 'Forfar', current_date - 3, 'match'), (t.id(602), t.id(200), 'Montrose', current_date - 10, 'match'), (t.id(603), t.id(201), 'Arbroath', current_date - 5, 'match');
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(390), t.id(200), 'Full Match', 9);
INSERT INTO event_player_stats (event_id, player_id, minutes_played, position) VALUES (t.id(601), t.id(301), 30, 'CM'), (t.id(601), t.id(301), 15, 'RW'), (t.id(601), t.id(390), 60, 'GK'), (t.id(602), t.id(390), 60, 'GK'), (t.id(603), t.id(301), 20, 'CM');
SELECT t.gives(2, format('SELECT string_agg(kind || minutes, '','' ORDER BY day, kind) FROM academy_ball_time((SELECT id FROM t.a)) WHERE player_id = %L', t.id(301)), 'match20,match45,club75,school45,home330', 'the coach sees time by day and kind, with matches');
SELECT t.gives(2, format('SELECT concat_ws(''/'', matches, minutes, other_team_matches, squad_matches, squad_minutes, possible_minutes, positions->0->>''position'', positions->0->>''minutes'') FROM academy_playing_time((SELECT id FROM t.a), current_date - 100) WHERE player_id = %L', t.id(301)), '2/65/1/2/45/120/CM/50', 'playing time is counted against the squad''s own matches');
SELECT t.rows(2, format('SELECT * FROM academy_playing_time((SELECT id FROM t.a), current_date - 100) WHERE player_id = %L', t.id(302)), 0, 'a coach sees no other squad''s playing time');
SELECT t.rows(p, 'SELECT player_id FROM academy_ball_time((SELECT id FROM t.a)) UNION ALL SELECT player_id FROM academy_playing_time((SELECT id FROM t.a), current_date - 100)', 0, 'person ' || p || ' sees no playing time') FROM unnest(ARRAY[6, 7, 9, 14]) p;
SELECT t.gives(7, format('SELECT remove_practice((academy_family_growing(%L)->''practice''->0->>''id'')::uuid)::text', t.id(301)), '', 'a family removes its own entry');
SELECT t.gives(7, format('SELECT remove_practice((x->>''id'')::uuid)::text FROM jsonb_array_elements(academy_family_growing(%L)->''practice'') x WHERE x->>''kind'' = ''club''', t.id(301)), 'error: not_allowed', 'but not the club''s');

-- Late developers
SELECT t.gives(2, format('SELECT quarter::text FROM academy_ages((SELECT id FROM t.a)) WHERE player_id = %L', t.id(301)), '4', 'a coach sees the birth quarter');
SELECT t.rows(2, 'SELECT * FROM academy_ages((SELECT id FROM t.a))', 2, 'of their own squad');
SELECT t.rows(7, 'SELECT * FROM academy_ages((SELECT id FROM t.a))', 0, 'a parent sees no ages');
SELECT t.gives(1, format('SELECT (plan_band_group((SELECT id FROM t.a), ''Mixed session'', current_date + 3, ''18:00'', ''Gussie Park'', ARRAY[%L, %L]::uuid[]) IS NOT NULL)::text', t.id(301), t.id(302)), 'true', 'the head plans a mixed group');
SELECT t.gives(2, format('SELECT plan_band_group((SELECT id FROM t.a), ''X'', current_date + 3, NULL, NULL, ARRAY[%L, %L]::uuid[])::text', t.id(301), t.id(302)), 'error: not_allowed', 'a coach takes only their own players');
SELECT t.gives(1, format('SELECT plan_band_group((SELECT id FROM t.a), ''X'', current_date + 3, NULL, NULL, ARRAY[%L]::uuid[])::text', t.id(303)), 'error: not_allowed', 'never another club''s child');
SELECT t.gives(1, 'SELECT plan_band_group((SELECT id FROM t.a), ''X'', current_date + 3, NULL, NULL, ARRAY[]::uuid[])::text', 'error: group_needs_players', 'a group needs players');
SELECT t.rows(2, 'SELECT * FROM academy_band_players', 1, 'a coach sees their own players in it');
SELECT t.gives(7, format('SELECT academy_family_growing(%L)->''groups''->0->>''title''', t.id(301)), 'Mixed session', 'the family sees the session');
SELECT t.rows(2, format('INSERT INTO academy_futures (player_id, why, support, review_on) VALUES (%L, ''Born in November'', ''Extra ball work'', current_date + 90) RETURNING 1', t.id(301)), 1, 'a coach adds someone to Futures');
SELECT t.gives(2, format('INSERT INTO academy_futures (player_id, why, support, review_on) VALUES (%L, ''x'', ''x'', current_date) RETURNING ''in''', t.id(302)), 'error: new row violates', 'but not from another squad');
SELECT t.rows(p, 'SELECT * FROM academy_futures', 0, 'person ' || p || ' does not see Futures') FROM unnest(ARRAY[4, 6, 7, 8, 9, 14, 21]) p;
SELECT t.gives(7, format('SELECT (academy_family_growing(%L) ? ''futures'')::text', t.id(301)), 'false', 'the family app never mentions the list');

-- Meetings
SELECT t.gives(2, format('SELECT add_action(%L, ''Two sessions with the U13s'', %L, current_date + 7)::text', t.id(301), t.id(3)), '', 'a coach gives someone an action');
SELECT t.gives(2, format('SELECT add_action(%L, ''x'', %L, current_date)::text', t.id(301), t.id(7)), 'error: owner_not_staff', 'a parent cannot be given one');
SELECT t.gives(2, format('SELECT add_action(%L, ''x'', %L, current_date)::text', t.id(301), t.id(6)), 'error: owner_not_staff', 'nor a scout, who could not read it');
SELECT t.gives(2, format('SELECT add_action(%L, ''x'', %L, current_date)::text', t.id(302), t.id(2)), 'error: not_allowed', 'nor about another squad''s player');
SELECT t.rows(p, 'SELECT * FROM academy_actions', 1, 'person ' || p || ' sees the action') FROM unnest(ARRAY[1, 2, 3, 4, 5, 21, 22]) p;
SELECT t.rows(p, 'SELECT * FROM academy_actions', 0, 'person ' || p || ' does not') FROM unnest(ARRAY[6, 7, 9, 14]) p;
SELECT t.rows(3, 'UPDATE academy_actions SET done_at = now() RETURNING 1', 1, 'its owner finishes it');
SELECT t.gives(3, 'UPDATE academy_actions SET owner_name = ''x'' RETURNING ''x''', 'error: permission denied', 'nobody rewrites who agreed to it');
SELECT t.rows(p, 'SELECT * FROM academy_staff((SELECT id FROM t.a))', 0, 'person ' || p || ' sees no staff list') FROM unnest(ARRAY[6, 7, 9, 14]) p;

-- School
SELECT t.rows(21, format('INSERT INTO academy_school_notes (player_id, attendance, going, note) VALUES (%L, 92, ''some_help'', ''Maths'') RETURNING 1', t.id(301)), 1, 'the education officer writes a school note');
SELECT t.rows(p, 'SELECT * FROM academy_school_notes', 1, 'person ' || p || ' reads it') FROM unnest(ARRAY[1, 5, 21]) p;
SELECT t.rows(p, 'SELECT * FROM academy_school_notes', 0, 'person ' || p || ' does not read it') FROM unnest(ARRAY[2, 3, 4, 6, 7, 9, 10, 14, 22]) p;
SELECT t.gives(2, format('INSERT INTO academy_school_notes (player_id, going) VALUES (%L, ''well'') RETURNING ''in''', t.id(301)), 'error: new row violates', 'a coach writes none');
SELECT t.gives(7, format('SELECT save_exam(%L, ''Nationals'', current_date + 5, current_date + 12)::text', t.id(301)), '', 'a parent adds exams');
SELECT t.gives(2, format('SELECT save_exam(%L, ''x'', current_date, current_date)::text', t.id(301)), 'error: not_allowed', 'a coach does not');
SELECT t.gives(7, format('SELECT save_exam(%L, ''x'', current_date, current_date - 1)::text', t.id(301)), 'error: new row for relation "academy_exams" violates', 'exams end after they start');
SELECT t.rows(p, 'SELECT * FROM academy_exams', 1, 'person ' || p || ' sees exam weeks') FROM unnest(ARRAY[1, 2, 4, 21]) p;
SELECT t.rows(p, 'SELECT * FROM academy_exams', 0, 'person ' || p || ' does not see exam weeks') FROM unnest(ARRAY[6, 9, 11, 14]) p;
SELECT t.gives(11, format('SELECT remove_exam(%L)::text', (SELECT id FROM academy_exams)), 'error: not_allowed', 'another parent cannot remove them');
SELECT t.gives(21, format('SELECT save_workshop((SELECT id FROM t.a), current_date - 1, ''Online safety'', ''Community team'', ARRAY[%L]::uuid[])::text', t.id(301)), '', 'a workshop is recorded with who came');
SELECT t.gives(6, format('SELECT save_workshop((SELECT id FROM t.a), current_date, ''x'', NULL, ARRAY[%L]::uuid[])::text', t.id(301)), 'error: not_allowed', 'not by a scout');
SELECT t.gives(7, format('SELECT academy_family_growing(%L)->''workshops''->0->>''title''', t.id(301)), 'Online safety', 'the family sees the workshop');
SELECT t.gives(7, format('SELECT (academy_family_growing(%L)::text LIKE ''%%Maths%%'')::text', t.id(301)), 'false', 'and never the school note');

-- Video
SELECT t.rows(2, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''Scan early'', ''tactical'') RETURNING 1', t.id(301)), 1, 'a goal to film');
SELECT t.rows(2, format('INSERT INTO academy_goal_clips (goal_id, player_id, title, url, audience, position, moment, starts_at_seconds, question) SELECT id, player_id, ''Turn'', ''https://x.test/a'', v.a, ''midfielder'', ''with_ball'', 80, ''What did you see?'' FROM academy_goals, (VALUES (''family''), (''staff'')) v(a) WHERE title = ''Scan early'' AND player_id = %L RETURNING 1', t.id(301)), 2, 'a coach asks about a clip');
SELECT t.gives(8, format('SELECT answer_clip((academy_family_growing(%L)->''clips''->0->>''id'')::uuid, ''Space behind'')::text', t.id(301)), '', 'the player answers');
SELECT t.gives(2, 'SELECT answer || '' '' || answered_by_name FROM academy_goal_clips WHERE answer IS NOT NULL', 'Space behind Person 8', 'the coach reads the answer');
SELECT t.gives(8, format('SELECT jsonb_array_length(academy_family_growing(%L)->''clips'')::text', t.id(301)), '1', 'staff clips stay with staff');
SELECT t.gives(8, format('SELECT answer_clip(%L, ''x'')::text', (SELECT id FROM academy_goal_clips WHERE audience = 'staff' AND question IS NOT NULL LIMIT 1)), 'error: not_allowed', 'and cannot be answered');
SELECT t.gives(11, format('SELECT answer_clip(%L, ''x'')::text', (SELECT id FROM academy_goal_clips WHERE answer IS NOT NULL)), 'error: not_allowed', 'nor by another family');
SELECT t.gives(2, 'INSERT INTO academy_goal_clips (goal_id, player_id, title, url, answer) SELECT id, player_id, ''x'', ''https://x.test'', ''Made up'' FROM academy_goals LIMIT 1 RETURNING ''in''', 'error: permission denied', 'a coach cannot write the player''s answer');

-- Tests
SELECT t.gives(4, format('SELECT save_academy_tests(current_date, ''10 m sprint'', ''s'', ''{"%s": 1.92}'')::text', t.id(301)), '1', 'the physio records a test');
SELECT t.gives(2, format('SELECT save_academy_tests(current_date, ''10 m sprint'', ''s'', ''{"%s": 1.90}'')::text', t.id(301)), '1', 'a coach corrects it');
SELECT t.gives(2, 'SELECT string_agg(value::float::text, '','') FROM academy_tests((SELECT id FROM t.a))', '1.9', 'one result a day');
SELECT t.gives(2, format('SELECT save_academy_tests(current_date, ''10 m sprint'', ''s'', ''{"%s": 1.90, "%s": 2}'')::text', t.id(301), t.id(302)), 'error: not_allowed', 'not for another squad');
SELECT t.gives(7, format('SELECT save_academy_tests(current_date, ''10 m sprint'', ''s'', ''{"%s": 1.5}'')::text', t.id(301)), 'error: not_allowed', 'nor by a parent');
SELECT t.rows(p, 'SELECT * FROM academy_tests((SELECT id FROM t.a))', 0, 'person ' || p || ' sees no squad results') FROM unnest(ARRAY[6, 7, 9, 14, 21]) p;
SELECT t.gives(7, format('SELECT academy_family_growing(%L)->''tests''->0->>''test''', t.id(301)), '10 m sprint', 'the family sees their own');

-- Steps towards the first team
SELECT t.rows(2, format('INSERT INTO academy_milestones (player_id, kind, happened_on, detail) VALUES (%L, ''first_team_training'', current_date, ''One session'') RETURNING 1', t.id(301)), 1, 'a coach records a step');
SELECT t.gives(7, format('INSERT INTO academy_milestones (player_id, kind, happened_on) VALUES (%L, ''debut'', current_date) RETURNING ''in''', t.id(301)), 'error: new row violates', 'a parent does not');
SELECT t.gives(7, format('SELECT player_passport(%L)->''milestones''->0->>''kind''', t.id(301)), 'first_team_training', 'it is in the passport');
SELECT t.rows(p, 'SELECT * FROM academy_milestones', 0, 'person ' || p || ' reads none') FROM unnest(ARRAY[6, 9, 14]) p;

-- Coaches
SELECT t.gives(3, format('SELECT save_coach_plan((SELECT id FROM t.a), %L, ''2026/27'', ''Asking more questions'', NULL, NULL)::text', t.id(3)), '', 'a coach writes their own plan');
SELECT t.gives(1, format('SELECT save_coach_plan((SELECT id FROM t.a), %L, ''2026/27'', ''Asking more questions'', ''A visit'', NULL)::text', t.id(3)), '', 'the head adds support');
SELECT t.gives(2, format('SELECT save_coach_plan((SELECT id FROM t.a), %L, ''2026/27'', ''x'', NULL, NULL)::text', t.id(3)), 'error: not_allowed', 'another coach does not');
SELECT t.gives(1, format('SELECT save_coach_plan((SELECT id FROM t.a), %L, ''2026/27'', ''x'', NULL, NULL)::text', t.id(9)), 'error: not_allowed', 'nobody plans for someone outside the academy');
SELECT t.rows(1, format('INSERT INTO academy_coach_log (academy_id, user_id, on_day, kind, title, learned) SELECT id, %L, current_date, ''observed'', ''U14 session'', ''Good pace'' FROM t.a RETURNING 1', t.id(3)), 1, 'the head writes up an observation');
SELECT t.gives(3, format('INSERT INTO academy_coach_log (academy_id, user_id, on_day, kind, title) SELECT id, %L, current_date, ''observed'', ''x'' FROM t.a RETURNING ''in''', t.id(3)), 'error: new row violates', 'nobody observes themselves');
SELECT t.gives(1, format('INSERT INTO academy_coach_log (academy_id, user_id, on_day, kind, title) SELECT id, %L, current_date, ''reflection'', ''x'' FROM t.a RETURNING ''in''', t.id(3)), 'error: new row violates', 'nor writes someone else''s reflection');
SELECT t.rows(3, format('INSERT INTO academy_coach_log (academy_id, user_id, on_day, kind, title, hours) SELECT id, %L, current_date, ''course'', ''B licence'', 6 FROM t.a RETURNING 1', t.id(3)), 1, 'a coach logs a course');
SELECT t.rows(p, 'SELECT 1 FROM academy_coach_log UNION ALL SELECT 1 FROM academy_coach_plans', 3, 'person ' || p || ' reads the plan and log') FROM unnest(ARRAY[1, 3]) p;
SELECT t.rows(p, 'SELECT 1 FROM academy_coach_log UNION ALL SELECT 1 FROM academy_coach_plans', 0, 'person ' || p || ' reads neither') FROM unnest(ARRAY[2, 4, 7, 9, 10, 14]) p;
SELECT t.rows(3, 'DELETE FROM academy_coach_log RETURNING 1', 1, 'a coach deletes only what they wrote');

-- Mind skills
SELECT t.rows(22, format('INSERT INTO academy_mind_focus (player_id, skill, practice) VALUES (%L, ''reset'', ''One breath'') RETURNING 1', t.id(301)), 1, 'the psychologist sets a skill');
SELECT t.gives(2, format('INSERT INTO academy_mind_focus (player_id, skill, practice) VALUES (%L, ''goal'', ''x'') RETURNING ''in''', t.id(301)), 'error: duplicate key', 'one at a time');
SELECT t.gives(8, format('SELECT log_mind_try((academy_family_growing(%L)->''mind''->>''id'')::uuid, current_date, ''a_bit'')::text', t.id(301)), '', 'the player says how it went');
SELECT t.gives(11, format('SELECT log_mind_try(%L, current_date, ''yes'')::text', (SELECT id FROM academy_mind_focus)), 'error: not_allowed', 'nobody else''s family can');
SELECT t.rows(p, 'SELECT * FROM academy_mind_tries', 1, 'person ' || p || ' sees how it went') FROM unnest(ARRAY[1, 2, 22]) p;
SELECT t.rows(p, 'SELECT 1 FROM academy_mind_tries UNION ALL SELECT 1 FROM academy_mind_focus', 0, 'person ' || p || ' sees no mind skills') FROM unnest(ARRAY[4, 5, 6, 7, 9, 14, 21]) p;

-- The family's own view, and tidying up
SELECT t.gives(p, format('SELECT academy_family_growing(%L)::text', t.id(301)), 'error: not_allowed', 'person ' || p || ' cannot open the family view') FROM unnest(ARRAY[2, 9, 11]) p;
UPDATE academies SET practice_enabled = false, school_enabled = false, mind_enabled = false WHERE id = (SELECT id FROM t.a);
SELECT t.gives(7, format('SELECT concat(x->''practice'', x->''exams'', x->''mind'') FROM (SELECT academy_family_growing(%L) AS x) q', t.id(301)), 'nullnullnull', 'switched off, the family sees none of it');
SELECT t.rows(21, 'SELECT 1 FROM academy_school_notes UNION ALL SELECT 1 FROM academy_exams', 0, 'nor do staff');
SELECT t.rows(2, 'SELECT * FROM academy_ball_time((SELECT id FROM t.a))', 0, 'nor the coaches');
UPDATE players SET team_id = t.id(203) WHERE id = t.id(301); SELECT clear_old_growing();
DO $$ BEGIN IF EXISTS (SELECT 1 FROM academy_practice) OR EXISTS (SELECT 1 FROM academy_school_notes) OR EXISTS (SELECT 1 FROM academy_mind_focus) OR EXISTS (SELECT 1 FROM academy_futures) OR EXISTS (SELECT 1 FROM academy_actions)
  OR NOT EXISTS (SELECT 1 FROM academy_milestones) THEN RAISE EXCEPTION 'FAILED leaving clears the record'; END IF; INSERT INTO t.passed VALUES ('leaving clears everything but the milestones'); END $$;
SELECT t.gives(0, format('SELECT academy_family_growing(%L)::text', t.id(301)), 'error: permission denied', 'signed out, nothing answers');
SELECT count(*) || ' growing checks passed' FROM t.passed;
