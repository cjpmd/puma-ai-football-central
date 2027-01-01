-- Follows 20270123090000_academy_staff_list.sql, with an academy of its own.
-- 1101 head (also coaches B), 1102 administrator, 1103 coach of A by role, 1104 coach of B by team, 1105 physio, 1106 scout, 1107 parent, 1108 stranger, 1109 system administrator, 1110 club secretary,
-- 1111 head of another academy, 1112 a coach whose role has ended, 1113 coach of a team outside the academy, 1114 physio with no name
TRUNCATE t.passed;
INSERT INTO auth.users (id) SELECT t.id(n) FROM generate_series(1101, 1114) n;
INSERT INTO profiles (id, name, email, phone, roles) SELECT t.id(n), CASE WHEN n = 1114 THEN ' ' ELSE 'Person ' || n END, 'p' || n || '@x.test', '0' || n, CASE WHEN n = 1109 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(1101, 1114) n;
INSERT INTO clubs (id, name) VALUES (t.id(1120), 'Staff FC'), (t.id(1121), 'Away FC');
INSERT INTO teams (id, club_id, name, age_group) VALUES (t.id(1130), t.id(1120), 'A', 'U13'), (t.id(1131), t.id(1120), 'B', 'U14'), (t.id(1132), t.id(1120), 'First', 'Open'), (t.id(1133), t.id(1121), 'Away', 'U13');
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(1140), 'Staff Academy', t.id(1120), 'cas'), (t.id(1141), 'Away Academy', t.id(1121), 'cas');
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(1130), t.id(1140)), (t.id(1131), t.id(1140)), (t.id(1133), t.id(1141));
INSERT INTO user_academies (user_id, academy_id, role, team_ids, ends_on) VALUES (t.id(1101), t.id(1140), 'head_of_academy', NULL, NULL), (t.id(1102), t.id(1140), 'academy_admin', NULL, NULL), (t.id(1103), t.id(1140), 'academy_coach', ARRAY[t.id(1130)], NULL),
  (t.id(1105), t.id(1140), 'physio', NULL, NULL), (t.id(1105), t.id(1140), 'nutritionist', NULL, current_date + 9), (t.id(1106), t.id(1140), 'scout', NULL, NULL), (t.id(1111), t.id(1141), 'head_of_academy', NULL, NULL),
  (t.id(1112), t.id(1140), 'academy_coach', NULL, current_date - 1), (t.id(1114), t.id(1140), 'physio', ARRAY[t.id(1131)], NULL);
INSERT INTO user_teams (user_id, team_id, role, through_academy) VALUES (t.id(1104), t.id(1131), 'team_coach', false), (t.id(1101), t.id(1131), 'team_manager', false), (t.id(1101), t.id(1130), 'team_manager', true), (t.id(1102), t.id(1130), 'team_manager', true), (t.id(1113), t.id(1132), 'team_coach', false);
INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(1110), t.id(1120), 'club_secretary');
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(1150), t.id(1130), 'Sam', 1);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(1107), t.id(1150), 'parent');
INSERT INTO team_staff (id, team_id, name, role) VALUES (t.id(1160), t.id(1132), 'Kit Man', 'team_helper'), (t.id(1161), t.id(1132), 'Old name', 'team_manager');
INSERT INTO user_staff (user_id, staff_id) VALUES (t.id(1113), t.id(1161));
CREATE FUNCTION t.team(n int) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT format('SELECT COALESCE(string_agg(person_name || '':'' || array_to_string(roles, ''+''), '','' ORDER BY person_name), ''none'') FROM team_people(ARRAY[%L]::uuid[])', t.id(n)) $$;
CREATE FUNCTION t.list(col text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT format('SELECT COALESCE(string_agg(%s, '','' ORDER BY user_id), ''none'') FROM academy_staff_list(%L)', col, t.id(1140)) $$;

-- Who works with each team
SELECT t.gives(1101, t.team(1130), 'Person 1103:academy_coach,Person 1105:nutritionist+physio', 'A has its coach and whoever covers every squad, and not those who only lead');
SELECT t.gives(1101, t.team(1131), 'No name yet:physio,Person 1101:team_manager,Person 1104:team_coach,Person 1105:nutritionist+physio', 'a head who coaches B is listed for that');
SELECT t.gives(1113, t.team(1132), 'Kit Man:team_helper,Person 1113:team_coach+team_manager', 'a club team, with a record that has no account and one person once');
SELECT t.gives(w, t.team(1130), 'Person 1103:academy_coach,Person 1105:nutritionist+physio', 'person ' || w || ' sees who works with A') FROM unnest(ARRAY[1102, 1103, 1105, 1109, 1110]) w;
SELECT t.gives(w, t.team(1130), 'none', 'person ' || w || ' does not') FROM unnest(ARRAY[1104, 1106, 1107, 1108, 1111, 1112, 1113]) w;
SELECT t.gives(0, t.team(1130), 'error: permission denied', 'nor anyone signed out');
SELECT t.gives(1101, format('SELECT count(DISTINCT team_id)::text FROM team_people(ARRAY[%L, %L, %L]::uuid[])', t.id(1130), t.id(1131), t.id(1133)), '2', 'asking for several gives only your own');

-- Everyone who works here
SELECT t.gives(w, t.list('person_name'), 'Person 1101,Person 1102,Person 1103,Person 1104,Person 1105,Person 1106,' || 'p1114@x.test', 'person ' || w || ' sees everyone, scouts too') FROM unnest(ARRAY[1101, 1102, 1109]) w;
SELECT t.gives(w, t.list('person_name'), 'Person 1101,Person 1102,Person 1103,Person 1104,Person 1105,No name yet', 'person ' || w || ' sees their colleagues, and no address in place of a name') FROM unnest(ARRAY[1103, 1104, 1105]) w;
SELECT t.gives(w, t.list('person_name'), 'none', 'person ' || w || ' sees nobody') FROM unnest(ARRAY[1106, 1107, 1108, 1110, 1111, 1112, 1113]) w;
SELECT t.gives(0, t.list('person_name'), 'error: permission denied', 'nor anyone signed out');
SELECT t.gives(1102, t.list('phone'), '01101,01102,01103,01104,01105,01106,01114', 'whoever leads reads phone numbers');
SELECT t.gives(1103, t.list('phone || email'), '01103p1103@x.test', 'a coach reads only their own');
SELECT t.gives(1101, format('SELECT (roles->0->''squads''->0->>''name'') FROM academy_staff_list(%L) WHERE user_id = %L', t.id(1140), t.id(1103)), 'A', 'a coach of one squad');
SELECT t.gives(1101, format('SELECT (roles->1->>''squads'') IS NULL || (roles->0->>''until'') FROM academy_staff_list(%L) WHERE user_id = %L', t.id(1140), t.id(1105)), 'true' || (current_date + 9), 'every squad, and the day one role ends');
SELECT t.gives(1101, format('SELECT (jobs->0->>''name'') || jsonb_array_length(jobs) || jsonb_array_length(roles) FROM academy_staff_list(%L) WHERE user_id = %L', t.id(1140), t.id(1101)), 'B11', 'a job with a team, and never the place held for leading');
SELECT count(*) || ' staff list checks passed' FROM t.passed;
