-- 6001 head, 6002 coach, 6003 parent, 6004 the player, 6005 stranger, 6006 physio, 6007 another academy's head, 6008 administrator
TRUNCATE t.passed;
ALTER TABLE players ADD COLUMN IF NOT EXISTS photo_url text;
ALTER TABLE team_privacy_settings ADD COLUMN IF NOT EXISTS show_player_stats_to_parents boolean DEFAULT true, ADD COLUMN IF NOT EXISTS show_player_stats_to_players boolean DEFAULT true;
INSERT INTO auth.users SELECT t.id(n) FROM generate_series(6001, 6008) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', ARRAY[]::text[] FROM generate_series(6001, 6008) n ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
INSERT INTO clubs (id, name) VALUES (t.id(6100), 'Passport club'), (t.id(6101), 'Somewhere else');
INSERT INTO teams (id, club_id, name, age_group) VALUES (t.id(6200), t.id(6100), 'U14s', 'U14'), (t.id(6201), t.id(6100), 'U15s', 'U15'), (t.id(6202), t.id(6101), 'Sunday side', 'U14');
INSERT INTO academies (id, name, club_id, framework) SELECT x.id, x.name, x.club, (SELECT framework FROM academies LIMIT 1) FROM (VALUES (t.id(6300), 'Passport academy', t.id(6100)), (t.id(6301), 'Elsewhere', t.id(6101))) x(id, name, club);
INSERT INTO academy_squads (academy_id, team_id) VALUES (t.id(6300), t.id(6200));
INSERT INTO user_academies (user_id, academy_id, role) VALUES (t.id(6001), t.id(6300), 'head_of_academy'), (t.id(6002), t.id(6300), 'academy_coach'), (t.id(6006), t.id(6300), 'physio'), (t.id(6007), t.id(6301), 'head_of_academy'), (t.id(6008), t.id(6300), 'academy_admin');
INSERT INTO players (id, team_id, name, squad_number, date_of_birth) VALUES (t.id(6400), t.id(6200), 'Robin Vale', 8, '2013-03-01');
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(6003), t.id(6400), 'parent'), (t.id(6004), t.id(6400), 'self');
-- Two halves of one match, a call-up, last season either side of 1 July, another club, and one not played yet.
INSERT INTO events (id, team_id, title, date, event_type) VALUES (t.id(6501), t.id(6200), 'M', '2025-08-02', 'match'), (t.id(6502), t.id(6201), 'M', '2026-06-30', 'match'), (t.id(6503), t.id(6200), 'M', '2026-07-01', 'match'),
  (t.id(6504), t.id(6202), 'M', '2025-09-01', 'match'), (t.id(6505), t.id(6200), 'M', current_date + 1, 'match');
INSERT INTO event_player_stats (event_id, player_id, minutes_played, position) VALUES (t.id(6501), t.id(6400), 30, 'CM'), (t.id(6501), t.id(6400), 20, 'RW'), (t.id(6502), t.id(6400), 40, 'SUB'), (t.id(6503), t.id(6400), 60, 'CM'), (t.id(6504), t.id(6400), 70, 'GK'), (t.id(6505), t.id(6400), 99, 'CB');
INSERT INTO fitness_test_result (player_id, test_date, test_name, value, unit) VALUES (t.id(6400), '2026-02-01', '10 m sprint', 1.9, 's'), (t.id(6400), '2025-09-01', '10 m sprint', 2.1, 's');
INSERT INTO academy_goals (id, player_id, title, corner, status, created_by_name) VALUES (t.id(6600), t.id(6400), 'Scan', 'tactical', 'achieved', 'C'), (t.id(6601), t.id(6400), 'Old', 'social', 'dropped', 'C');
INSERT INTO academy_goal_clips (goal_id, player_id, title, url, audience, added_by_name) VALUES (t.id(6600), t.id(6400), 'Seen', 'https://x.test/1', 'family', 'C'), (t.id(6600), t.id(6400), 'Hidden', 'https://x.test/2', 'staff', 'C');
CREATE FUNCTION t.pass(part text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT format('SELECT %s FROM (SELECT player_passport(%L) AS j) x', part, t.id(6400)) $$;

SELECT t.gives(p, t.pass('j->>''name'''), 'Robin Vale', 'person ' || p || ' reads it') FROM unnest(ARRAY[6001, 6002, 6003, 6004, 6008]) p;
SELECT t.gives(p, t.pass('j->>''name'''), 'error: not_allowed', 'person ' || p || ' does not') FROM unnest(ARRAY[6005, 6006, 6007]) p;
SELECT t.gives(0, t.pass('j->>''name'''), 'error: permission denied', 'nor anyone signed out');
-- What it says
SELECT t.gives(6003, t.pass('(SELECT string_agg(concat_ws('' '', r->>''season'', r->>''team'', r->>''matches'', r->>''minutes''), '', '') FROM jsonb_array_elements(j->''played'') r)'), '2026 U14s 1 60, 2025 Sunday side 1 70, 2025 U14s 1 50, 2025 U15s 1 40', 'the family reads every match, by season, and none to come');
SELECT t.gives(6002, t.pass('(SELECT string_agg(r->>''team'', '', '') FROM jsonb_array_elements(j->''played'') r)'), 'U14s, U14s, U15s', 'the coach reads only this club''s');
SELECT t.gives(6002, t.pass('(SELECT string_agg(r->>''position'', '', '') FROM jsonb_array_elements(j->''positions'') r)'), 'CM, CM, RW', 'the bench is not a position');
SELECT t.gives(6003, t.pass('(SELECT string_agg(trim_scale((r->>''value'')::numeric)::text, '', '') FROM jsonb_array_elements(j->''tests'') r)'), '2.1, 1.9', 'tests, oldest first');
SELECT t.gives(p, t.pass('(SELECT string_agg(r->>''title'', '', '') FROM jsonb_array_elements(j->''clips'') r)'), 'Seen', 'only shared clips, person ' || p) FROM unnest(ARRAY[6001, 6003]) p;
SELECT t.gives(6003, t.pass('jsonb_array_length(j->''goals'')::text'), '1', 'no dropped goals');
-- A team that keeps numbers from families
INSERT INTO team_privacy_settings (team_id, show_player_stats_to_parents, show_player_stats_to_players) VALUES (t.id(6200), false, true);
SELECT t.gives(6003, t.pass('(SELECT string_agg(r->>''team'', '', '') FROM jsonb_array_elements(j->''played'') r)'), 'Sunday side, U15s', 'a parent isn''t shown them here either');
SELECT t.gives(6004, t.pass('jsonb_array_length(j->''played'')::text'), '4', 'a player is, when the team says so');
DELETE FROM team_privacy_settings WHERE team_id = t.id(6200);
-- The player's words
SELECT t.gives(6003, format('SELECT save_passport_words(%L, '' I like passing '', ''left'', ''Midfield'')::text', t.id(6400)), '', 'a parent writes them');
SELECT t.gives(6002, t.pass('concat_ws(''/'', j->>''about'', j->>''foot'', j->>''likesToPlay'')'), 'I like passing/left/Midfield', 'the coach reads them');
SELECT t.gives(6004, format('SELECT save_passport_words(%L, ''Mine'', '''', '''')::text', t.id(6400)), '', 'the player changes them');
SELECT t.gives(6003, t.pass('concat_ws(''/'', j->>''about'', j->>''foot'')'), 'Mine', 'an empty part goes away');
SELECT t.gives(p, format('SELECT save_passport_words(%L, ''x'', '''', '''')::text', t.id(6400)), 'error: not_allowed', 'person ' || p || ' cannot write them') FROM unnest(ARRAY[6001, 6002, 6005, 6006]) p;
SELECT t.gives(6003, format('SELECT save_passport_words(%L, ''x'', ''middle'', '''')::text', t.id(6400)), 'error: new row for relation "academy_passports" violates check', 'a foot is left, right or both');
-- The closing summary
SELECT t.gives(p, format('SELECT save_passport_summary(%L, ''x'')::text', t.id(6400)), 'error: not_allowed', 'person ' || p || ' cannot sum up') FROM unnest(ARRAY[6002, 6003, 6004, 6005, 6006, 6007]) p;
SELECT t.gives(6001, format('SELECT save_passport_summary(%L, ''A pleasure'')::text', t.id(6400)), '', 'the head can');
SELECT t.gives(6003, t.pass('concat_ws(''/'', j->>''summary'', j->>''summaryBy'', j->>''about'', j->>''maySum'', j->>''mayWrite'')'), 'A pleasure/Person 6001/Mine/false/true', 'the family reads it, beside their own words');
SELECT t.gives(6001, t.pass('concat_ws(''/'', j->>''maySum'', j->>''mayWrite'')'), 'true/false', 'the head writes only the summary');
SELECT t.gives(p, 'SELECT about FROM academy_passports', 'error: permission denied', 'person ' || p || ' cannot go round it') FROM unnest(ARRAY[0, 6001, 6003, 6005]) p;
-- After leaving
UPDATE players SET team_id = t.id(6202) WHERE id = t.id(6400);
SELECT t.gives(6003, t.pass('j->>''summary'''), 'A pleasure', 'the family keeps it after leaving');
SELECT t.gives(p, t.pass('j->>''summary'''), 'error: not_allowed', 'person ' || p || ' no longer reads it') FROM unnest(ARRAY[6001, 6002, 6007]) p;
SELECT t.gives(6001, format('SELECT save_passport_summary(%L, ''x'')::text', t.id(6400)), 'error: not_allowed', 'nor changes it');
SELECT count(*) || ' passport checks passed' FROM t.passed;
