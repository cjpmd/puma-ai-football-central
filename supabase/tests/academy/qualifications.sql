-- Follows 20270124090000_staff_qualifications.sql, with the people of staff.sql.
-- 1101 head, 1102 administrator, 1103 coach of A by role, 1104 coach of B by team, 1105 physio, 1106 scout, 1107 parent, 1108 stranger, 1109 system administrator, 1110 club secretary,
-- 1111 head of another academy, 1112 a coach whose role has ended, 1113 coach of a team outside the academy
TRUNCATE t.passed;
CREATE FUNCTION t.adds(kind text, title text, by_whom text, got text, ends text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT format('SELECT (save_my_qualification(%L, %L, %L, %L::date, %L::date) IS NOT NULL)::text', kind, title, by_whom, got, ends) $$;
INSERT INTO staff_qualifications (id, user_id, kind, title, awarded_by, got_on, runs_out_on) VALUES
  (t.id(1170), t.id(1103), 'badge', 'C Licence', 'The FA', current_date - 90, current_date + 900), (t.id(1171), t.id(1105), 'first_aid', 'Pitchside first aid', NULL, NULL, current_date - 1),
  (t.id(1172), t.id(1106), 'course', 'Talent day', NULL, NULL, NULL), (t.id(1173), t.id(1113), 'badge', 'B Licence', NULL, NULL, NULL), (t.id(1174), t.id(1112), 'badge', 'Old badge', NULL, NULL, NULL);
CREATE FUNCTION t.mine() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT 'SELECT COALESCE(string_agg(title, '','' ORDER BY title), ''none'') FROM my_qualifications()' $$;
CREATE FUNCTION t.team_has(n int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT format('SELECT COALESCE(string_agg(title, '','' ORDER BY title), ''none'') FROM team_qualifications(ARRAY[%L]::uuid[])', t.id(n)) $$;
CREATE FUNCTION t.academy_has() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT format('SELECT COALESCE(string_agg(title, '','' ORDER BY title), ''none'') FROM academy_qualifications(%L)', t.id(1140)) $$;

-- Who reads them
-- First, because what is added below stays.
SELECT t.gives(1103, t.mine(), 'C Licence', 'your own list is yours alone');
SELECT t.gives(1108, t.mine(), 'none', 'a stranger has none');
SELECT t.gives(w, t.team_has(1130), 'C Licence,Pitchside first aid', 'person ' || w || ' reads what A''s staff have') FROM unnest(ARRAY[1101, 1102, 1103, 1105, 1109, 1110]) w;
SELECT t.gives(w, t.team_has(1130), 'none', 'person ' || w || ' does not') FROM unnest(ARRAY[1104, 1106, 1107, 1108, 1111, 1112, 1113]) w;
SELECT t.gives(0, t.team_has(1130), 'error: permission denied', 'nor anyone signed out, by team');
SELECT t.gives(1113, t.team_has(1132), 'B Licence', 'a team outside the academy');
SELECT t.gives(1101, t.academy_has(), 'C Licence,Pitchside first aid,Talent day', 'the head reads everyone''s, scouts too');
SELECT t.gives(1103, t.academy_has(), 'C Licence,Pitchside first aid', 'a coach reads their colleagues'', and no scout''s or former coach''s');
SELECT t.gives(w, t.academy_has(), 'none', 'person ' || w || ' reads nobody''s') FROM unnest(ARRAY[1106, 1107, 1108, 1110, 1111, 1112, 1113]) w;
SELECT t.gives(w, 'SELECT count(*)::text FROM staff_qualifications', 'error: permission denied', 'the table itself is closed to ' || w) FROM unnest(ARRAY[0, 1101, 1103, 1109]) w;

-- Who can add one
SELECT t.gives(w, t.adds('badge', ' Level 1 ', '', NULL, NULL), 'true', 'person ' || w || ' works here and can add one') FROM unnest(ARRAY[1101, 1102, 1103, 1104, 1105, 1106, 1110, 1111, 1113]) w;
SELECT t.gives(w, t.adds('badge', 'Level 1', NULL, NULL, NULL), 'error: not_allowed', 'person ' || w || ' does not') FROM unnest(ARRAY[1107, 1108, 1112]) w;
SELECT t.gives(0, t.adds('badge', 'Level 1', NULL, NULL, NULL), 'error: permission denied', 'nor anyone signed out');
SELECT t.gives(1103, t.adds('badge', 'Level 1', NULL, (current_date + 5)::text, NULL), 'error: said: The day you got it', 'not got in the future');
SELECT t.gives(1103, t.adds('badge', 'Level 1', NULL, current_date::text, (current_date - 5)::text), 'error: said: It can''t run out', 'not run out before it began');
SELECT t.gives(1103, t.adds('nonsense', 'Level 1', NULL, NULL, NULL), 'error: new row', 'a kind we know');
SELECT t.gives(1103, t.adds('badge', '  ', NULL, NULL, NULL), 'error: new row', 'with a name');
-- Changing and removing
SELECT t.gives(1103, format('SELECT (save_my_qualification(''badge'', ''New name'', NULL, NULL, NULL, %L) = %L)::text', t.id(1170), t.id(1170)), 'true', 'your own can be changed');
SELECT t.gives(w, format('SELECT save_my_qualification(''badge'', ''Mine now'', NULL, NULL, NULL, %L)::text', t.id(1170)), 'error: not_allowed', 'person ' || w || ' can''t change it') FROM unnest(ARRAY[1101, 1102, 1105, 1108, 1109]) w;
SELECT t.gives(w, format('SELECT remove_my_qualification(%L)::text', t.id(1170)), 'false', 'person ' || w || ' can''t remove it') FROM unnest(ARRAY[1101, 1102, 1105, 1108, 1109]) w;
SELECT t.gives(1103, format('SELECT remove_my_qualification(%L)::text', t.id(1170)), 'true', 'your own can go');
SELECT t.gives(1112, format('SELECT remove_my_qualification(%L)::text', t.id(1174)), 'true', 'even once you have left');
SELECT count(*) || ' qualification checks passed' FROM t.passed;
