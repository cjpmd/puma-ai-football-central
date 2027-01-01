-- Follows everything else in the same database. 976 runs club 100 and 12 is its other administrator. 974 manages team A (200), 3 coaches it, 7 is a parent of 301, 972 is the adult player 9393.
TRUNCATE t.passed; DELETE FROM t.ids;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS season_start date;
DELETE FROM tracker_sessions; DELETE FROM player_permissions WHERE kind = 'tracker';
INSERT INTO club_media (club_id, numbers_on, assessment_signed_on, assessment_signed_by) VALUES (t.id(100), false, current_date, 'DPO') ON CONFLICT (club_id) DO UPDATE SET numbers_on = false;
INSERT INTO auth.users (id) VALUES (t.id(9801)) ON CONFLICT DO NOTHING;
INSERT INTO clubs (id, name) VALUES (t.id(9800), 'Other club') ON CONFLICT DO NOTHING;
INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(9801), t.id(9800), 'club_admin');
INSERT INTO teams (id, club_id, name, age_group) VALUES (t.id(9802), t.id(9800), 'Theirs', 'U13');
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(7), t.id(301), 'parent'), (t.id(972), t.id(9393), 'self') ON CONFLICT DO NOTHING;

-- Nothing is reached directly, and nothing at all signed out.
SELECT t.gives(p, 'SELECT count(*)::text FROM ' || x, 'error: permission denied', 'person ' || p || ' cannot read ' || x) FROM unnest(ARRAY[0, 7, 976, 974]) p, unnest(ARRAY['tracker_connections', 'tracker_signins', 'tracker_links', 'tracker_people', 'tracker_inbox', 'tracker_inbox_rows', 'tracker_connection_log']) x;
SELECT t.no(p, f, 'permission denied', 'person ' || p || ' cannot call ' || f) FROM unnest(ARRAY[0, 976, 974]) p, unnest(ARRAY[format('tracker_staff(%L)', t.id(100)), format('signs_in_tracker(%L)', t.id(100)), 'clear_old_media()']) f;
SELECT t.no(0, f, 'permission denied', 'signed out cannot call ' || f) FROM unnest(ARRAY['my_tracker_signins()', format('open_tracker_connection(%L)', t.id(100)), format('open_tracker_inbox(%L)', t.id(200)), format('tracker_signins_to_use(%L)', t.id(100))]) f;

-- The club.
CREATE FUNCTION t.ask(first int, backup int, agrees boolean DEFAULT true) RETURNS text LANGUAGE sql AS $$ SELECT format('ask_tracker_signins(%L, %L, %L, %L)', t.id(100), agrees, t.id(first), t.id(backup)) $$;
SELECT t.no(976, t.ask(974, 3), 'numbers_off', 'not before the club has switched numbers on');
UPDATE club_media SET numbers_on = true WHERE club_id = t.id(100);
SELECT t.no(p, t.ask(974, 3), 'not_allowed', 'person ' || p || ' cannot connect a club') FROM unnest(ARRAY[1, 3, 4, 7, 10, 974, 9801]) p;
SELECT t.no(976, t.ask(974, 3, false), 'club_must_agree', 'the club agrees first');
SELECT t.no(976, t.ask(974, 974), 'two_people', 'the backup is somebody else');
SELECT t.no(976, t.ask(7, 3), 'not_club_staff', 'a parent is not staff');
SELECT t.no(976, t.ask(9801, 3), 'not_club_staff', 'nor is somebody from another club');
SELECT t.can(976, t.ask(974, 3), 'the club asks two people');
SELECT t.gives(976, format('SELECT string_agg(s->>''place'' || '' '' || (s->>''state''), '', '') FROM jsonb_array_elements(open_tracker_connection(%L)->''signins'') s', t.id(100)), 'first asked, backup asked', 'and sees that both are waiting');
SELECT t.can(976, t.ask(3, 974), 'they can change places');
SELECT t.can(976, t.ask(974, 3), 'and back');
SELECT t.gives(p, format('SELECT (open_tracker_connection(%L) IS NOT NULL)::text', t.id(100)), want, 'person ' || p || ' opening the connection') FROM (VALUES (12, 'true'), (974, 'true'), (3, 'true'), (4, 'error: not_allowed'), (7, 'error: not_allowed'), (9801, 'error: not_allowed')) v(p, want);
SELECT t.gives(974, format('SELECT concat(jsonb_array_length(c->''staff''), jsonb_array_length(c->''log'')) FROM (SELECT open_tracker_connection(%L) c) q', t.id(100)), '00', 'whoever signs in isn''t given the staff list or the record');
SELECT t.gives(p, 'SELECT count(*)::text FROM my_tracker_signins()', want, 'person ' || p || ' is asked') FROM (VALUES (974, '1'), (3, '1'), (976, '0'), (7, '0')) v(p, want);

-- Signing in.
SELECT t.gives(974, format('INSERT INTO t.ids SELECT ''first'', my_tracker_signin(%L) RETURNING k', t.id(100)), 'first', 'the manager has a place to sign in');
SELECT t.gives(3, format('INSERT INTO t.ids SELECT ''backup'', my_tracker_signin(%L) RETURNING k', t.id(100)), 'backup', 'and the coach');
SELECT t.gives(p, format('SELECT my_tracker_signin(%L)::text', t.id(100)), NULL, 'person ' || p || ' has none') FROM unnest(ARRAY[976, 7, 4, 9801]) p;
SELECT t.no(p, '(SELECT keep_tracker_signin(id, ''x'') FROM t.ids WHERE k = ''first'')', 'not_allowed', 'person ' || p || ' cannot sign in as the manager') FROM unnest(ARRAY[3, 7, 976, 9801]) p;
SELECT t.can(974, '(SELECT keep_tracker_signin(id, ''sealed-1'') FROM t.ids WHERE k = ''first'')', 'the manager signs in');
SELECT t.can(3, '(SELECT keep_tracker_signin(id, ''sealed-2'') FROM t.ids WHERE k = ''backup'')', 'so does the coach');
SELECT t.can(976, t.ask(974, 3), 'asking again');
SELECT t.gives(976, format('SELECT string_agg(s->>''state'', '', '') FROM jsonb_array_elements(open_tracker_connection(%L)->''signins'') s', t.id(100)), 'working, working', 'leaves a working sign-in alone');
SELECT t.gives(976, format('SELECT (open_tracker_connection(%L)::text LIKE ''%%sealed-%%'')::text', t.id(100)), 'false', 'what is sealed is never shown');

-- Teams.
CREATE FUNCTION t.link(team int, outside text DEFAULT 'pd-a') RETURNS text LANGUAGE sql AS $$ SELECT format('save_tracker_links(%L, current_date - 30, ''[{"id":"%s","name":"KV U16","team":"%s"}]'')', t.id(100), outside, t.id(team)) $$;
SELECT t.no(p, t.link(200), 'not_allowed', 'person ' || p || ' cannot link teams') FROM unnest(ARRAY[4, 7, 10, 9801]) p;
SELECT t.no(974, t.link(9802), 'not_allowed', 'nor can another club''s team be linked');
SELECT t.no(974, format('save_tracker_links(%L, current_date - 900, ''[]'')', t.id(100)), 'wrong_day', 'nor years of old sessions');
SELECT t.gives(974, format('SELECT start_tracker_check(%L, true)->>''due''', t.id(200)), 'false', 'nothing to look at before a team is linked');
SELECT t.can(974, t.link(200), 'the manager links the team');
SELECT t.gives(p, format('SELECT string_agg(sealed, '','') FROM tracker_signins_to_use(%L, %L)', t.id(100), t.id(200)), want, 'sign-ins for person ' || p) FROM (VALUES (974, 'sealed-1,sealed-2'), (3, 'sealed-1,sealed-2'), (4, NULL), (7, NULL), (976, NULL), (9801, NULL)) v(p, want);
SELECT t.gives(974, format('SELECT start_tracker_check(%L, false)->>''due''', t.id(200)), 'true', 'time to look');
SELECT t.gives(974, format('SELECT start_tracker_check(%L, true)->>''due''', t.id(200)), 'false', 'not twice at once');
SELECT t.no(p, format('start_tracker_check(%L, true)', t.id(200)), 'not_allowed', 'person ' || p || ' cannot look') FROM unnest(ARRAY[4, 7, 976, 9801]) p;

-- A new token replaces the last one only, and a refusal stops it.
SELECT t.gives(3, 'SELECT renew_tracker_signin(id, ''sealed-1'', ''sealed-1b'')::text FROM t.ids WHERE k = ''first''', 'true', 'a coach''s look renews the token');
SELECT t.gives(974, 'SELECT renew_tracker_signin(id, ''sealed-1'', ''sealed-1c'')::text FROM t.ids WHERE k = ''first''', 'false', 'an old one changes nothing');
SELECT t.no(p, '(SELECT renew_tracker_signin(id, ''sealed-1b'', ''x'') FROM t.ids WHERE k = ''first'')', 'not_allowed', 'person ' || p || ' cannot touch it') FROM unnest(ARRAY[7, 4, 9801]) p;
SELECT t.gives(974, 'SELECT renew_tracker_signin(id, ''sealed-1b'', NULL)::text FROM t.ids WHERE k = ''first''', 'true', 'PlayerData refused it');
SELECT t.gives(974, format('SELECT string_agg(sealed, '','') FROM tracker_signins_to_use(%L, %L)', t.id(100), t.id(200)), 'sealed-2', 'so the backup is used');
SELECT t.gives(976, format('SELECT c#>>''{log,0,what}'' || '' '' || (c#>>''{signins,0,state}'') FROM (SELECT open_tracker_connection(%L) c) q', t.id(100)), 'stopped stopped', 'and the club is told');

-- Players.
SELECT t.no(p, format('receive_tracker_people(%L, ''[{"id":"a1","name":"J Kerr"}]'')', t.id(200)), 'not_allowed', 'person ' || p || ' cannot add names') FROM unnest(ARRAY[4, 7, 976, 9801]) p;
SELECT t.can(3, format('receive_tracker_people(%L, ''[{"id":"a1","name":"J Kerr"},{"id":"a2","name":"B One"},{"id":"a3","name":"Trialist 2"}]'')', t.id(200)), 'names come in');
CREATE FUNCTION t.person(outside text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$ SELECT id FROM public.tracker_people WHERE outside_id = outside $$;
CREATE FUNCTION t.match(a1 int, a2 int) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT format('save_tracker_people(%L, ''[{"id":"%s","player":"%s"},{"id":"%s","player":"%s"},{"id":"%s","player":null}]'')', t.id(200), t.person('a1'), t.id(a1), t.person('a2'), t.id(a2), t.person('a3')) $$;
SELECT t.no(7, t.match(301, 9393), 'not_allowed', 'a parent matches nobody');
SELECT t.no(3, t.match(301, 302), 'not_allowed', 'not with another team''s player');
SELECT t.no(3, t.match(301, 301), 'player_twice', 'nor one player twice');
SELECT t.can(3, t.match(9393, 301), 'the coach matches them, wrongly');
SELECT t.can(3, t.match(301, 9393), 'and puts them right');

-- Sessions.
CREATE FUNCTION t.come(id text, title text DEFAULT 'Training') RETURNS text LANGUAGE sql AS $$ SELECT format('receive_tracker_session(%L, %L)', t.id(200), jsonb_build_object('id', id, 'title', title, 'match', false, 'startsAt', now() - interval '2 days', 'endsAt', now() - interval '47 hours', 'rows', '[
  {"athlete":"a1","distance":6543,"highSpeed":400,"sprintDistance":90,"sprints":7,"topSpeed":27.1},{"athlete":"a2","distance":7321,"highSpeed":500,"sprintDistance":120,"sprints":9,"topSpeed":30},{"athlete":"a3","distance":100},{"athlete":"a4","distance":100}]'::jsonb)) $$;
CREATE FUNCTION t.box(path text) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT open_tracker_inbox(%L)#>>%L', t.id(200), path) $$;
SELECT t.can(972, format('answer_permission(%L, ''tracker'', true, false)', t.id(9393)), 'the adult says yes to a tracker');
SELECT t.no(p, t.come('s1'), 'not_allowed', 'person ' || p || ' brings nothing in') FROM unnest(ARRAY[4, 7, 976, 9801]) p;
SELECT t.can(3, t.come('s1'), 'a session comes in');
SELECT t.gives(3, t.box('{sessions,0,unmatched}'), '1', 'with one athlete nobody has matched; the one left out isn''t counted');
SELECT t.gives(3, format('SELECT string_agg(coalesce(r->>''problem'', r->>''distance''), '','' ORDER BY r->>''problem'' NULLS LAST) FROM jsonb_array_elements(open_tracker_inbox(%L)#>''{sessions,0,rows}'') r', t.id(200)), 'permission,7321.0', 'no numbers for a child whose family hasn''t answered');
SELECT t.gives(3, format('SELECT (open_tracker_inbox(%L)::text LIKE ''%%6543%%'')::text', t.id(200)), 'false', 'not anywhere');
SELECT t.gives(p, t.box('{linked}'), 'error: not_allowed', 'person ' || p || ' cannot see what is waiting') FROM unnest(ARRAY[4, 7, 11, 976, 9801]) p;
SELECT t.gives(972, 'SELECT (my_family_media()::text LIKE ''%7321%'')::text', 'false', 'nor does it show in a family''s page');
SELECT t.can(7, format('answer_permission(%L, ''tracker'', true, true)', t.id(301)), 'the family says yes');
SELECT t.can(3, t.come('s1'), 'and the next look');
SELECT t.gives(3, t.box('{sessions,1}'), NULL, 'changes the session that is there');
SELECT t.gives(3, format('SELECT (open_tracker_inbox(%L)::text LIKE ''%%6543%%'')::text', t.id(200)), 'true', 'now with the child''s numbers');
SELECT t.gives(3, format('INSERT INTO t.ids SELECT ''s1'', (open_tracker_inbox(%L)#>>''{sessions,0,id}'')::uuid RETURNING k', t.id(200)), 's1', 'the coach opens it');
SELECT t.no(p, '(SELECT keep_tracker_session(id, NULL, ''Training'') FROM t.ids WHERE k = ''s1'')', 'not_allowed', 'person ' || p || ' cannot keep it') FROM unnest(ARRAY[4, 7, 976, 9801]) p;
SELECT t.gives(3, 'SELECT (keep_tracker_session(id, NULL, ''Training'') IS NOT NULL)::text FROM t.ids WHERE k = ''s1''', 'true', 'the coach keeps it');
SELECT t.no(3, '(SELECT keep_tracker_session(id, NULL, ''Again'') FROM t.ids WHERE k = ''s1'')', 'already_imported', 'once');
SELECT t.gives(3, format('SELECT concat_ws('' '', s->>''label'', s->>''supplier'', jsonb_array_length(s->''rows'')) FROM (SELECT open_team_media(%L)#>''{sessions,0}'' s) q', t.id(200)), 'Training playerdata 2', 'it joins the team''s numbers');
SELECT t.gives(7, 'SELECT (my_family_media()::text LIKE ''%"Training"%'')::text', 'false', 'and the family sees nothing until it is shared');
SELECT t.can(3, t.come('s1', 'Changed'), 'PlayerData sends it again');
SELECT t.gives(3, t.box('{sessions,0}'), NULL, 'and it doesn''t come back');
SELECT t.gives(3, format('SELECT start_tracker_check(%L, true)->>''finished''', t.id(200)), '["s1"]', 'nor is it asked for');
SELECT t.can(3, t.come('s2'), 'another comes in');
SELECT t.gives(3, format('INSERT INTO t.ids SELECT ''s2'', (open_tracker_inbox(%L)#>>''{sessions,0,id}'')::uuid RETURNING k', t.id(200)), 's2', 'and is opened');
SELECT t.no(7, '(SELECT leave_tracker_session(id) FROM t.ids WHERE k = ''s2'')', 'not_allowed', 'a parent leaves nothing out');
SELECT t.can(3, t.come('s3', 'Third'), 'and a third');

-- A mind changed while it waits.
SELECT t.can(7, format('answer_permission(%L, ''tracker'', false, false)', t.id(301)), 'the family says no');
SELECT t.gives(3, format('SELECT (open_tracker_inbox(%L)::text LIKE ''%%6543%%'' OR open_tracker_inbox(%L)::text LIKE ''%%J Kerr%%'' OR open_team_media(%L)::text LIKE ''%%6543%%'')::text', t.id(200), t.id(200), t.id(200)), 'false', 'and everything of the child''s is gone, name and numbers');
SELECT t.can(3, '(SELECT leave_tracker_session(id) FROM t.ids WHERE k = ''s2'')', 'the coach leaves one out');
SELECT t.gives(3, format('SELECT jsonb_array_length(open_tracker_inbox(%L)->''sessions'')::text', t.id(200)), '1', 'one is left');

-- Somebody who no longer works there.
DELETE FROM user_teams WHERE user_id = t.id(3); DELETE FROM user_clubs WHERE user_id = t.id(3); UPDATE user_academies SET ends_on = current_date - 1 WHERE user_id = t.id(3);
SELECT t.gives(974, format('SELECT count(*)::text FROM tracker_signins_to_use(%L, %L)', t.id(100), t.id(200)), '0', 'their sign-in is never used again');
SELECT t.gives(974, t.box('{working}'), 'false', 'staff are told it isn''t working');
SELECT t.gives(3, format('SELECT (open_tracker_connection(%L) IS NOT NULL)::text', t.id(100)), 'error: not_allowed', 'and they see nothing');

-- Switched off, and ended.
UPDATE club_media SET numbers_on = false WHERE club_id = t.id(100);
SELECT t.gives(974, t.box('{linked}'), 'false', 'numbers off hides what is waiting');
SELECT t.no(974, t.come('s4'), 'numbers_off', 'and lets nothing in');
UPDATE club_media SET numbers_on = true WHERE club_id = t.id(100);
SELECT t.no(p, format('end_tracker_connection(%L, true)', t.id(100)), 'not_allowed', 'person ' || p || ' cannot end it') FROM unnest(ARRAY[974, 3, 7, 9801]) p;
BEGIN;
SELECT t.can(976, format('end_tracker_connection(%L, false)', t.id(100)), 'the club ends it and keeps the numbers');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_team_media(%L)->''sessions'')::text', t.id(200)), '1', 'they stay');
DO $$ BEGIN IF (SELECT count(*) FROM tracker_signins) + (SELECT count(*) FROM tracker_people) + (SELECT count(*) FROM tracker_links) + (SELECT count(*) FROM tracker_inbox_rows) > 0 THEN RAISE EXCEPTION 'something was left behind'; END IF; END $$;
ROLLBACK;
SELECT t.can(976, format('end_tracker_connection(%L, true)', t.id(100)), 'or ends it and deletes them');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_team_media(%L)->''sessions'')::text', t.id(200)), '0', 'they go');
SELECT t.gives(976, format('SELECT (open_tracker_connection(%L)->>''connection'') IS NULL', t.id(100)), 'true', 'nothing is connected');
SELECT count(*) || ' PlayerData connection checks passed' FROM t.passed;
