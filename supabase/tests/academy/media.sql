-- Follows media_before.sql and 20270107090000_video_numbers_and_nations.sql.
TRUNCATE t.passed;
CREATE FUNCTION t.can(who int, q text, what text) RETURNS void LANGUAGE sql AS $$ SELECT t.gives(who, 'SELECT coalesce((' || q || ')::text, '''')', '', what) $$;
CREATE FUNCTION t.no(who int, q text, why text, what text) RETURNS void LANGUAGE sql AS $$ SELECT t.gives(who, 'SELECT (' || q || ')::text', 'error: ' || why, what) $$;
CREATE FUNCTION t.look(who int, team int, path text) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT open_team_media(%L)#>>%L', t.id(team), path) $$;
CREATE FUNCTION t.mine(player int) RETURNS text LANGUAGE sql AS $$ SELECT format('(SELECT x FROM jsonb_array_elements(my_family_media()) x WHERE x->>''player'' = %L)', t.id(player)) $$;
CREATE TABLE t.ids (k text PRIMARY KEY, id uuid); GRANT ALL ON t.ids TO authenticated;

-- Nothing is reached directly.
SELECT t.gives(p, 'SELECT count(*)::text FROM ' || x, 'error: permission denied', 'person ' || p || ' cannot read ' || x) FROM unnest(ARRAY[0, 7, 10, 12, 974]) p, unnest(ARRAY['club_media', 'team_sharing', 'player_permissions', 'player_permission_log', 'match_videos', 'tracker_sessions', 'tracker_numbers', 'tracker_names', 'team_media_opened']) x;
SELECT t.no(p, f, 'permission denied', 'person ' || p || ' cannot call ' || f) FROM unnest(ARRAY[0, 9, 974]) p, unnest(ARRAY['clear_old_media()', format('permission_state(%L, ''tracker'')', t.id(301)), format('adds_team_media(%L)', t.id(200))]) f;
SELECT t.no(0, f, 'permission denied', 'signed out cannot call ' || f) FROM unnest(ARRAY['my_family_media()', format('open_team_media(%L)', t.id(200)), format('open_club_media(%L)', t.id(100))]) f;

-- The club switches it on, once the assessment is signed.
SELECT t.no(p, format('save_club_media(%L, ''england'', true, true, true, current_date, ''DPO'')', t.id(100)), 'not_allowed', 'person ' || p || ' cannot switch a club on') FROM unnest(ARRAY[1, 3, 7, 9, 10, 974]) p;
SELECT t.no(12, format('save_club_media(%L, ''england'', true, false, false, NULL, NULL)', t.id(100)), 'new row for relation "club_media" violates', 'nothing goes on without a signed assessment');
SELECT t.no(12, format('save_club_media(%L, ''england'', true, false, false, current_date, ''  '')', t.id(100)), 'new row for relation "club_media" violates', 'nor with nobody named');
SELECT t.no(12, format('save_club_media(%L, ''france'', false, false, false, NULL, NULL)', t.id(100)), 'new row for relation "clubs" violates', 'a nation is one of four');
SELECT t.no(974, format('save_match_video(%L, NULL, NULL, ''clip'', ''Press'', ''https://x.test/1'', NULL, false, false)', t.id(200)), 'video_off', 'no video before the club says so');
SELECT t.can(12, format('save_club_media(%L, ''england'', true, true, false, current_date, ''DPO'')', t.id(100)), 'the club admin switches it on');
SELECT t.gives(12, format('SELECT open_club_media(%L)->>''nation''', t.id(100)), 'england', 'and sets the nation');

-- Who opens a team's page.
SELECT t.gives(p, t.look(p, 200, '{videoOn}'), 'true', 'person ' || p || ' opens the team') FROM unnest(ARRAY[1, 2, 3, 4, 972, 974]) p;
SELECT t.gives(p, t.look(p, 200, '{videoOn}'), 'error: not_allowed', 'person ' || p || ' does not') FROM unnest(ARRAY[5, 6, 7, 8, 9, 10, 976, 13, 14, 971]) p;
SELECT t.gives(p, 'SELECT string_agg(team_name, '','') FROM media_teams()', want, 'person ' || p || ' is offered') FROM (VALUES (974, 'A'), (9, NULL), (976, NULL), (971, NULL), (4, 'A,B')) v(p, want);

-- The manager's settings.
SELECT t.no(p, format('save_team_sharing(%L, ''coaches'', true, true, true, true, true, true)', t.id(200)), 'not_allowed', 'person ' || p || ' cannot set what families see') FROM unnest(ARRAY[2, 3, 4, 7, 9, 10, 12]) p;

-- A family's answer.
SELECT t.no(p, format('answer_permission(%L, ''tracker'', true, true)', t.id(301)), 'not_allowed', 'person ' || p || ' cannot answer for p1') FROM unnest(ARRAY[3, 9, 10, 11, 974]) p;
SELECT t.no(7, format('answer_permission(%L, ''tracker'', true, false)', t.id(301)), 'ask_the_child', 'a yes means the child was asked');
SELECT t.can(8, format('answer_permission(%L, ''tracker'', true, false)', t.id(301)), 'the player says yes');
SELECT t.gives(974, format('SELECT x->>''tracker'' FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', t.id(200), t.id(301)), 'waiting', 'a child''s own yes is not enough');
SELECT t.can(7, format('answer_permission(%L, ''tracker'', true, true)', t.id(301)), 'a parent says yes');
SELECT t.gives(974, format('SELECT x->>''tracker'' FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', t.id(200), t.id(301)), 'yes', 'now it is a yes');
SELECT t.can(973, format('answer_permission(%L, ''tracker'', false, false)', t.id(301)), 'the other parent says no');
SELECT t.gives(974, format('SELECT x->>''tracker'' FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', t.id(200), t.id(301)), 'no', 'one no is a no');
SELECT t.gives(974, format('SELECT (open_team_media(%L)::text LIKE ''%%Person 973%%'')::text', t.id(200)), 'false', 'staff are never told who said it');
SELECT t.can(973, format('answer_permission(%L, ''tracker'', true, true)', t.id(301)), 'and changes their mind');
SELECT t.can(972, format('answer_permission(%L, ''tracker'', true, false)', t.id(9393)), 'an adult answers alone');
SELECT t.can(975, format('answer_permission(%L, ''tracker'', true, true)', t.id(9392)), 'a five-year-old''s parent says yes');

-- Numbers.
SELECT t.no(p, format('import_tracker(%L, NULL, current_date, ''Training'', ''catapult'', ''[{"name":"J","player":"%s","distance":4321}]'')', t.id(200), t.id(301)), 'not_allowed', 'person ' || p || ' imports nothing') FROM unnest(ARRAY[4, 7, 9, 10, 976, 971]) p;
SELECT t.no(974, format('import_tracker(%L, NULL, current_date, ''T'', ''catapult'', ''[{"player":"%s","distance":4321}]'')', t.id(200), v.p), 'no_permission', v.what) FROM (VALUES (t.id(9390), 'nobody has answered for this player'), (t.id(9392), 'under 8 is off until the manager says'), (t.id(302), 'not this team''s player')) v(p, what);
SELECT t.no(974, format('import_tracker(%L, NULL, current_date + 1, ''T'', ''catapult'', ''[{"player":"%s","distance":4321}]'')', t.id(200), t.id(301)), 'wrong_day', 'not a day to come');
SELECT t.no(974, format('import_tracker(%L, NULL, current_date, ''T'', ''catapult'', ''[{"player":"%s","distance":99000}]'')', t.id(200), t.id(301)), 'new row for relation "tracker_numbers" violates', 'nobody runs 99 km');
SELECT t.no(974, format('import_tracker(%L, NULL, current_date, ''T'', ''catapult'', ''[{"player":"%s","topSpeed":80}]'')', t.id(200), t.id(301)), 'new row for relation "tracker_numbers" violates', 'or at 80 km/h');
SELECT t.no(974, format('import_tracker(%L, NULL, current_date, ''T'', ''catapult'', ''[{"player":"%s"}]'')', t.id(200), t.id(301)), 'new row for relation "tracker_numbers" violates', 'a row says something');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_team_media(%L)->''sessions'')::text', t.id(200)), '0', 'a refused file leaves nothing behind');
SELECT t.gives(3, format('INSERT INTO t.ids SELECT ''s'', import_tracker(%L, NULL, current_date, ''Training'', ''catapult'', ''[{"name":"JK 8","player":"%s","minutes":60,"distance":4321,"sprintDistance":200,"sprints":9,"highSpeed":400,"topSpeed":27.1}]'') RETURNING k', t.id(200), t.id(301)), 's', 'a coach imports a file');
SELECT t.no(3, format('import_tracker(%L, NULL, current_date, ''Training'', ''catapult'', ''[{"player":"%s","distance":4321}]'')', t.id(200), t.id(301)), 'already_imported', 'the same session is not counted twice');
SELECT t.gives(974, format('SELECT open_team_media(%L)#>>''{names,0,name}''', t.id(200)), 'JK 8', 'the match is remembered');
SELECT t.gives(4, format('SELECT open_team_media(%L)#>>''{sessions,0,rows,0,distance}''', t.id(200)), '4321.0', 'the physio reads the numbers');
SELECT t.gives(7, replace('SELECT jsonb_array_length(@@#>''{numbers}'')::text', '@@', t.mine(301)), '0', 'the family sees nothing until it is shared');
SELECT t.no(p, '(SELECT share_tracker(id, true) FROM t.ids WHERE k = ''s'')', 'not_allowed', 'person ' || p || ' cannot share') FROM unnest(ARRAY[3, 4, 7, 9, 10, 12]) p;
SELECT t.can(974, '(SELECT share_tracker(id, true) FROM t.ids WHERE k = ''s'')', 'the manager shares');
SELECT t.gives(7, replace('SELECT @@#>>''{numbers,0,minutes}'' || coalesce(@@#>>''{numbers,0,distance}'', '' and no distance'')', '@@', t.mine(301)), '60.0 and no distance', 'only what is switched on');
SELECT t.can(974, format('save_team_sharing(%L, ''coaches'', true, false, true, true, true, true)', t.id(200)), 'the manager opens distance and speed, and lets coaches share');
SELECT t.gives(7, replace('SELECT concat_ws(''/'', x->>''distance'', x->>''topSpeed'', x->>''sprints'') FROM (SELECT @@#>''{numbers,0}'' x) q', '@@', t.mine(301)), '4321.0/27.1', 'distance and speed, not sprints');
SELECT t.can(3, '(SELECT share_tracker(id, true) FROM t.ids WHERE k = ''s'')', 'now a coach may share');
SELECT t.no(4, '(SELECT share_tracker(id, true) FROM t.ids WHERE k = ''s'')', 'not_allowed', 'the physio still may not');
SELECT t.gives(11, 'SELECT (my_family_media()::text LIKE ''%4321%'')::text', 'false', 'another family sees none of it');
SELECT t.gives(974, format('SELECT (import_tracker(%L, NULL, current_date, ''Fun'', ''other'', ''[{"player":"%s","distance":900,"topSpeed":14}]'') IS NOT NULL)::text', t.id(200), t.id(9392)), 'true', 'under 8 once the manager allows it');
SELECT t.can(974, format('(SELECT share_tracker((open_team_media(%L)#>>''{sessions,0,id}'')::uuid, true))', t.id(200)), 'and shares it');
SELECT t.gives(975, 'SELECT (my_family_media()::text LIKE ''%topSpeed%'')::text', 'false', 'speed is not shown under 13');

-- Video.
SELECT t.no(974, format('save_match_video(%L, NULL, %L, ''match'', ''v Rovers'', ''https://x.test/m'', NULL, false, false)', t.id(200), t.id(9391)), 'tell_other_team', 'the other team is told first');
SELECT t.no(974, format('save_match_video(%L, NULL, NULL, ''clip'', ''Press'', ''http://x.test/1'', NULL, false, false)', t.id(200)), 'new row for relation "match_videos" violates', 'https only');
SELECT t.no(p, format('save_match_video(%L, NULL, NULL, ''clip'', ''Press'', ''https://x.test/1'', NULL, false, false)', t.id(200)), 'not_allowed', 'person ' || p || ' adds no video') FROM unnest(ARRAY[4, 6, 7, 9, 10, 976, 971]) p;
SELECT t.gives(974, format('INSERT INTO t.ids SELECT ''m'', save_match_video(%L, NULL, %L, ''match'', ''v Rovers'', ''https://x.test/m'', NULL, true, true) RETURNING k', t.id(200), t.id(9391)), 'm', 'a match link');
SELECT t.gives(974, format('INSERT INTO t.ids SELECT ''c'', save_match_video(%L, NULL, %L, ''clip'', ''Press'', ''https://x.test/c'', 65, false, true) RETURNING k', t.id(200), t.id(9391)), 'c', 'a team clip');
SELECT t.gives(7, replace('SELECT string_agg(v->>''title'', '','') FROM jsonb_array_elements(@@#>''{videos}'') v', '@@', t.mine(301)), 'Press', 'the club has not allowed full matches');
SELECT t.can(12, format('save_club_media(%L, ''england'', true, true, true, current_date, ''DPO'')', t.id(100)), 'the club allows them');
SELECT t.gives(7, replace('SELECT count(*)::text FROM jsonb_array_elements(@@#>''{videos}'') v', '@@', t.mine(301)), '2', 'then the family sees both');
SELECT t.gives(11, 'SELECT (my_family_media()::text LIKE ''%x.test%'')::text', 'false', 'another squad''s family sees neither');

SELECT t.gives(974, format('SELECT bool_and(jsonb_typeof(e->''match'') = ''boolean'')::text FROM jsonb_array_elements(open_team_media(%L)->''events'') e', t.id(200)), 'true', 'an event with no type is simply not a match');

-- Changing a mind.
SELECT t.can(8, format('answer_permission(%L, ''filming'', false, false)', t.id(301)), 'the player doesn''t want to be filmed');
SELECT t.gives(7, replace('SELECT count(*)::text FROM jsonb_array_elements(@@#>''{videos}'') v', '@@', t.mine(301)), '0', 'film he could be in is hidden from families');
SELECT t.gives(974, format('SELECT count(*)::text FROM jsonb_array_elements(open_team_media(%L)->''videos'') v WHERE (v->>''needsCheck'')::boolean', t.id(200)), '2', 'and staff are asked to look');
SELECT t.gives(2, format('INSERT INTO academy_goal_clips (goal_id, player_id, title, url) SELECT id, player_id, ''C'', ''https://x.test/g'' FROM academy_goals WHERE player_id = %L LIMIT 1 RETURNING ''in''', t.id(301)), 'error: no_filming', 'no new clip of him either');
SELECT t.can(7, format('answer_permission(%L, ''tracker'', false, false)', t.id(301)), 'a parent stops the tracker');
SELECT t.gives(974, format('SELECT (open_team_media(%L)::text LIKE ''%%4321%%'' OR open_team_media(%L)::text LIKE ''%%JK 8%%'')::text', t.id(200), t.id(200)), 'false', 'his numbers and the name match are gone');
SELECT t.gives(974, format('SELECT (jsonb_array_length(open_team_media(%L)->''opened'') > 2)::text', t.id(200)), 'true', 'the manager sees who has looked');
SELECT t.gives(3, t.look(3, 200, '{opened}'), NULL, 'a coach does not');
SELECT t.can(3, '(SELECT remove_match_video(id) FROM t.ids WHERE k = ''c'')', 'a coach removes a clip');
SELECT t.no(7, '(SELECT remove_match_video(id) FROM t.ids WHERE k = ''m'')', 'not_allowed', 'a parent does not');

DELETE FROM player_permissions WHERE player_id = t.id(9393);
-- An adult answers alone. 972 is Big One himself; 975 is linked to him as a parent.
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(975), t.id(9393), 'parent');
SELECT t.no(975, format('answer_permission(%L, ''tracker'', %L, true)', t.id(9393), a), 'adult_answers', 'a parent cannot say ' || a || ' for an adult') FROM unnest(ARRAY[true, false]) a;
INSERT INTO player_permissions (player_id, kind, user_id, agrees, child_asked, answered_by_name) VALUES (t.id(9393), 'tracker', t.id(975), false, false, 'From before he was 18') ON CONFLICT DO NOTHING;
SELECT t.gives(974, format('SELECT x->>''tracker'' FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', t.id(200), t.id(9393)), 'waiting', 'an adult who has not answered is waiting, whatever a parent once said');
SELECT t.can(972, format('answer_permission(%L, ''tracker'', true, false)', t.id(9393)), 'he says yes');
SELECT t.gives(974, format('SELECT x->>''tracker'' FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', t.id(200), t.id(9393)), 'yes', 'and his own answer is the one that counts');

-- Tidying.
UPDATE match_videos SET keep_until = current_date - 1; UPDATE tracker_sessions SET day = current_date - 900;
SELECT clear_old_media();
SELECT t.gives(974, format('SELECT concat(jsonb_array_length(m->''videos''), jsonb_array_length(m->''sessions'')) FROM (SELECT open_team_media(%L) m) q', t.id(200)), '00', 'old links and numbers go by themselves');
SELECT count(*) || ' video, numbers and permission checks passed' FROM t.passed;
