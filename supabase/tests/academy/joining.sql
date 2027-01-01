-- Follows 20270122090000_joining_form.sql, with an academy of its own.
-- 1001 head, 1002 administrator, 1003 coach of A, 1004 coach of B, 1005 physio, 1006 wellbeing officer, 1007 scout, 1008 analyst, 1009 system administrator, 1010 club administrator,
-- 1011 mum of Sam in A, 1012 Sam, 1013 parent of Bee in B, 1014 stranger, 1015 an adult player in A, 1016 dad of Sam, 1017 that adult's mum
TRUNCATE t.passed;
INSERT INTO auth.users (id) SELECT t.id(n) FROM generate_series(1001, 1017) n;
INSERT INTO profiles (id, name, email, phone, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', '07700 90' || n, CASE WHEN n = 1009 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(1001, 1017) n;
INSERT INTO clubs (id, name) VALUES (t.id(1020), 'Joining FC');
INSERT INTO teams (id, club_id, name, age_group, season_start) VALUES (t.id(1030), t.id(1020), 'A', 'U13', DATE '2026-07-01'), (t.id(1031), t.id(1020), 'B', 'U14', NULL), (t.id(1032), t.id(1020), 'Sunday side', 'U13', NULL);
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(1040), 'Joining Academy', t.id(1020), 'cas');
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(1030), t.id(1040)), (t.id(1031), t.id(1040));
INSERT INTO user_academies (user_id, academy_id, role, team_ids) VALUES (t.id(1001), t.id(1040), 'head_of_academy', NULL), (t.id(1002), t.id(1040), 'academy_admin', NULL), (t.id(1003), t.id(1040), 'academy_coach', ARRAY[t.id(1030)]),
  (t.id(1005), t.id(1040), 'physio', NULL), (t.id(1006), t.id(1040), 'academy_welfare_officer', NULL), (t.id(1007), t.id(1040), 'scout', NULL), (t.id(1008), t.id(1040), 'analyst', NULL);
INSERT INTO user_teams (user_id, team_id, role, through_academy) VALUES (t.id(1004), t.id(1031), 'team_coach', false), (t.id(1002), t.id(1030), 'team_manager', true);
INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(1010), t.id(1020), 'club_admin');
INSERT INTO players (id, team_id, name, squad_number, date_of_birth, kit_sizes) VALUES (t.id(1050), t.id(1030), 'Sam Sample', 1, DATE '2014-02-01', '{"Old hat": "M"}'), (t.id(1051), t.id(1030), 'Adult One', 2, DATE '2000-02-01', NULL),
  (t.id(1052), t.id(1031), 'Bee', 1, DATE '2013-02-01', NULL), (t.id(1053), t.id(1032), 'Sunday Kid', 1, DATE '2014-02-01', NULL);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(1011), t.id(1050), 'parent'), (t.id(1016), t.id(1050), 'parent'), (t.id(1012), t.id(1050), 'self'), (t.id(1013), t.id(1052), 'parent'), (t.id(1015), t.id(1051), 'self'), (t.id(1017), t.id(1051), 'parent'),
  (t.id(1011), t.id(1053), 'parent');
INSERT INTO team_kit_items (team_id, name, category, available_sizes) VALUES (t.id(1030), 'Shirt', 'kit', '["S", "M"]'), (t.id(1030), 'Shorts', 'kit', '[]');
CREATE FUNCTION t.part(p int, part text) RETURNS text LANGUAGE sql AS $$ SELECT COALESCE((SELECT state FROM public.joining_parts(t.id(p)) x WHERE x.part = $2), 'not asked') $$;
CREATE FUNCTION t.keep(p int, part text, said text) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT save_joining(%L, %L, %L)::text', t.id(p), part, said) $$;

-- Off until signed for
SELECT t.gives(1011, 'SELECT my_joining()::text', '[]', 'nothing is asked while it is off');
SELECT t.gives(1011, t.keep(1050, 'details', '{}'), 'error: not_allowed', 'and nothing is taken');
SELECT t.gives(1001, format('SELECT count(*)::text FROM academy_joining(%L)', t.id(1040)), '0', 'nor is there a list');
SELECT t.gives(1001, format('UPDATE academies SET joining_enabled = true WHERE id = %L RETURNING ''on''', t.id(1040)), 'error: new row for relation', 'the assessment comes first');
SELECT t.gives(1001, format('UPDATE academies SET joining_enabled = true, dpia_signed_on = current_date, dpia_signed_by = ''X'' WHERE id = %L RETURNING ''on''', t.id(1040)), 'on', 'then the head switches it on');
SELECT t.gives(n, 'SELECT count(*)::text FROM player_joining', 'error: permission denied', 'nobody reads the table itself, person ' || n) FROM unnest(ARRAY[1001, 1003, 1009, 1011]) n;

-- Who is asked
SELECT t.gives(1011, 'SELECT string_agg(x->>''name'', '','') FROM jsonb_array_elements(my_joining()) x', 'Sam Sample', 'a parent is asked about the academy player, not the Sunday side');
SELECT t.gives(1011, 'SELECT string_agg(x->>''part'' || ''='' || (x->>''state''), '','') FROM jsonb_array_elements(my_joining()->0->''parts'') x', 'details=todo,contacts=todo,health=todo,permission=todo,kit=todo', 'for everything that applies');
SELECT t.gives(1011, 'SELECT my_joining()->0->''answers''->>''myPhone''', '07700 901011', 'with their own number to start from');
SELECT t.gives(1012, 'SELECT (my_joining()->0->>''mayAnswer'') || COALESCE(my_joining()->0->>''answers'', ''-'')', 'false-', 'a player under 18 is told a parent does it, and shown no answers');
SELECT t.gives(1015, 'SELECT my_joining()->0->>''mayAnswer''', 'true', 'an adult answers for themselves');
SELECT t.gives(1017, 'SELECT (my_joining()->0->>''mayAnswer'') || COALESCE(my_joining()->0->>''answers'', ''-'')', 'false-', 'and their mum is shown nothing');
SELECT t.gives(n, t.keep(1050, 'details', '{}'), 'error: not_allowed', 'person ' || n || ' cannot answer for Sam') FROM unnest(ARRAY[1001, 1003, 1005, 1009, 1012, 1013, 1014]) n;
SELECT t.gives(1011, t.keep(1053, 'details', '{}'), 'error: not_allowed', 'nor is the Sunday side asked anything');

-- Each part
SELECT t.gives(1011, t.keep(1050, 'details', '{"wrong": " It is spelt Samuel "}'), '', 'a mistake can be pointed out');
SELECT t.gives(1011, t.keep(1050, 'contacts', x), 'error: ' || e, 'contacts: ' || why) FROM (VALUES ('{"oneName": "Mum"}', 'joining_contact', 'a name needs a number'), ('{"oneName": "Mum", "onePhone": "ring me"}', 'joining_phone', 'a number has to be one'),
  ('{"oneName": "Mum", "onePhone": "07700 900123", "twoPhone": "07700 900124"}', 'joining_contact', 'a second number needs a name')) v(x, e, why);
SELECT t.gives(1011, t.keep(1050, 'contacts', '{"oneName": "Mum", "oneWho": "Mother", "onePhone": "07700 900123", "twoName": "Gran", "twoPhone": "01382 000000"}'), '', 'who to call');
SELECT t.gives(1011, t.keep(1050, 'health', x), 'error: joining_health', 'health: ' || why) FROM (VALUES ('{"treatmentOk": true}', 'silence is not "nothing"'), ('{"conditions": "Asthma"}', 'the treatment question is answered'), ('{"conditions": "Asthma", "nothing": true, "treatmentOk": true}', 'not both')) v(x, why);
SELECT t.gives(1011, t.keep(1050, 'health', '{"conditions": "Asthma", "treatment": "Blue inhaler", "dietary": "No nuts", "treatmentOk": true}'), '', 'health and food');
SELECT t.gives(1013, t.keep(1052, 'health', '{"nothing": true, "treatmentOk": false}'), '', 'or nothing to tell');
SELECT t.gives(1011, t.keep(1050, 'kit', '{"Shirt": "M", "Shorts": "", "Cape": "XL"}'), '', 'kit sizes');
SELECT t.gives(0, CASE WHEN (SELECT kit_sizes FROM players WHERE id = t.id(1050)) = '{"Shirt": "M", "Old hat": "M"}'::jsonb THEN 'SELECT 1::text' ELSE 'SELECT 0::text' END, '1', 'only for the kit this squad has, and keeping the rest');
SELECT t.gives(1011, format('SELECT answer_permission(%L, ''photos'', true, false)::text', t.id(1050)), 'error: ask_the_child', 'photos: the child is asked too');
SELECT t.gives(1011, format('SELECT answer_permission(%L, ''photos'', false, false)::text', t.id(1050)), '', 'and no is an answer');
SELECT t.gives(1011, 'SELECT string_agg(DISTINCT x->>''state'', '','') FROM jsonb_array_elements(my_joining()->0->''parts'') x', 'done', 'then it is finished');
SELECT t.gives(1016, 'SELECT (my_joining()->0->''answers''->>''oneName'') || (my_joining()->0->''answers''->>''conditions'')', 'MumAsthma', 'the other parent sees the same answers');
SELECT t.gives(1016, 'SELECT string_agg(DISTINCT x->>''state'', '','') FROM jsonb_array_elements(my_joining()->0->''parts'') x', 'done', 'and isn''t asked again');
SELECT t.gives(1011, t.keep(1050, 'anything', '{}'), 'error: joining_part', 'there is no other part');

-- What a club uses decides what is asked
INSERT INTO club_media (club_id, video_on, numbers_on, assessment_signed_on, assessment_signed_by, updated_by_name) VALUES (t.id(1020), true, false, current_date, 'X', 'X');
SELECT t.gives(1011, 'SELECT string_agg(x->>''kind'', '','') FROM jsonb_array_elements(my_joining()->0->''answers''->''permissions'') x', 'photos,filming,outside', 'filming is asked about once the club films');
SELECT CASE WHEN t.part(1050, 'permission') = 'todo' THEN t.gives(0, 'SELECT 1::text', '1', 'so there is a new question') ELSE t.gives(0, 'SELECT 0::text', '1', 'so there is a new question') END;
DELETE FROM club_media WHERE club_id = t.id(1020);

-- A document to agree to, sent before they joined
SELECT t.gives(1001, format('SELECT (send_notice(%L, ''families'', ''{}'', ''Code of conduct'', ''Please read'', NULL, true) IS NOT NULL)::text', t.id(1040)), 'true', 'a code of conduct');
SELECT t.gives(1011, 'SELECT my_joining()->0->''answers''->''documents''->0->>''title''', 'Code of conduct', 'is part of the form');
SELECT t.gives(1012, 'SELECT read_notice((SELECT id FROM my_notices() LIMIT 1), true)::text', '', 'the player can agree to it');
SELECT t.gives(1011, 'SELECT x->>''state'' FROM jsonb_array_elements(my_joining()->0->''parts'') x WHERE x->>''part'' = ''documents''', 'todo', 'but an adult has to as well');
SELECT t.gives(1016, 'SELECT read_notice((SELECT id FROM my_notices() LIMIT 1), true)::text', '', 'dad does');
SELECT t.gives(1011, 'SELECT x->>''state'' FROM jsonb_array_elements(my_joining()->0->''parts'') x WHERE x->>''part'' = ''documents''', 'done', 'and mum isn''t asked too');

-- Staff: what is missing, and who reads the answers
SELECT t.gives(n, format('SELECT COALESCE(string_agg(player_name || '':'' || may_open, '','' ORDER BY player_name), ''none'') FROM academy_joining(%L)', t.id(1040)), want, 'the list for person ' || n)
  FROM (VALUES (1001, 'Adult One:true,Bee:true,Sam Sample:true'), (1002, 'Adult One:false,Bee:false,Sam Sample:false'), (1003, 'Adult One:true,Sam Sample:true'), (1004, 'Bee:true'), (1005, 'Adult One:true,Bee:true,Sam Sample:true'), (1006, 'Adult One:true,Bee:true,Sam Sample:true'),
    (1007, 'none'), (1008, 'none'), (1009, 'none'), (1010, 'none'), (1011, 'none'), (1014, 'none')) v(n, want);
SELECT t.gives(1002, format('SELECT array_to_string(missing, '','') || ''/'' || COALESCE(wrong, ''-'') FROM academy_joining(%L) WHERE player_name = ''Sam Sample''', t.id(1040)), '/It is spelt Samuel', 'an administrator sees that nothing is missing, and the spelling to put right');
SELECT t.gives(1003, format('SELECT array_to_string(missing, '','') || linked FROM academy_joining(%L) WHERE player_name = ''Adult One''', t.id(1040)), 'details,contacts,health,permission,kit,documentstrue', 'and what is missing');
SELECT t.gives(n, format('SELECT concat_ws(''/'', c->>''oneName'', c->>''conditions'', c->>''dietary'') FROM player_joining_card(%L) c', t.id(1050)), 'Mum/Asthma/No nuts', 'person ' || n || ' looks after Sam') FROM unnest(ARRAY[1001, 1003, 1005, 1006]) n;
SELECT t.gives(n, format('SELECT player_joining_card(%L)::text', t.id(1050)), 'error: not_allowed', 'person ' || n || ' reads no answers') FROM unnest(ARRAY[1002, 1004, 1007, 1008, 1009, 1010, 1011, 1012, 1014]) n;
SELECT t.gives(1003, format('SELECT jsonb_array_length(player_joining_card(%L)->''adults'')::text', t.id(1050)), '2', 'with both parents'' accounts');
SELECT t.gives(n, format('SELECT count(*)::text FROM player_medical WHERE player_id = %L', t.id(1050)), want, 'medical notes read directly, person ' || n)
  FROM (VALUES (1001, '1'), (1002, '0'), (1003, '1'), (1004, '0'), (1005, '1'), (1009, '0'), (1010, '0'), (1011, '1')) v(n, want);
SELECT t.gives(1010, format('INSERT INTO player_medical (player_id, conditions) VALUES (%L, ''x'') RETURNING ''y''', t.id(1051)), 'error: new row violates', 'a club administrator writes none');
SELECT t.gives(n, format('SELECT joining_put_right(%L)::text', t.id(1050)), 'error: not_allowed', 'person ' || n || ' puts nothing right') FROM unnest(ARRAY[1004, 1007, 1009, 1011]) n;
SELECT t.gives(1002, format('SELECT joining_put_right(%L)::text', t.id(1050)), '', 'the administrator does');
SELECT t.gives(1002, format('SELECT COALESCE(wrong, ''-'') FROM academy_joining(%L) WHERE player_name = ''Sam Sample''', t.id(1040)), '-', 'and it is gone');

-- Reminders
SELECT t.gives(n, format('SELECT follows_joining(%L)::text', t.id(1030)), want, 'may remind A, person ' || n) FROM (VALUES (1001, 'true'), (1002, 'true'), (1003, 'true'), (1004, 'false'), (1007, 'false'), (1010, 'false'), (1011, 'false')) v(n, want);
SELECT t.gives(1001, format('SELECT count(*)::text FROM joining_alert_people(%L)', t.id(1030)), 'error: permission denied', 'nobody asks the database who would be told');
SELECT t.gives(0, CASE WHEN (SELECT string_agg(user_id::text, ',') FROM joining_alert_people(t.id(1030))) = t.id(1015)::text THEN 'SELECT 1::text' ELSE 'SELECT 0::text' END, '1', 'only whoever hasn''t finished, and can');
SELECT t.gives(1004, format('SELECT joining_reminded(%L)::text', t.id(1030)), 'error: not_allowed', 'another squad''s coach marks nothing');
SELECT t.gives(1003, format('SELECT joining_reminded(%L)::text', t.id(1030)), '', 'a reminder is noted');
SELECT CASE WHEN (SELECT count(*) FROM joining_alert_people(t.id(1030))) = 0 THEN t.gives(0, 'SELECT 1::text', '1', 'nobody twice in a day') ELSE t.gives(0, 'SELECT 0::text', '1', 'nobody twice in a day') END;

-- A new season
UPDATE player_joining SET details_at = now() - interval '20 months', contacts_at = now() - interval '20 months', health_at = now() - interval '20 months', kit_at = now() - interval '20 months' WHERE player_id = t.id(1050);
SELECT t.gives(1011, 'SELECT string_agg(x->>''state'', '','') FROM jsonb_array_elements(my_joining()->0->''parts'') x', 'check,check,check,done,check,done', 'last season''s answers are checked again');
SELECT t.gives(1003, format('SELECT array_to_string(missing, '','') || ''/'' || array_to_string(to_check, '','') FROM academy_joining(%L) WHERE player_name = ''Sam Sample''', t.id(1040)), '/details,contacts,health,kit', 'and staff see that, not that they are missing');
SELECT t.gives(1011, t.keep(1050, 'same', '{}'), '', 'nothing has changed');
SELECT t.gives(1011, 'SELECT string_agg(DISTINCT x->>''state'', '','') FROM jsonb_array_elements(my_joining()->0->''parts'') x', 'done', 'is one press');
SELECT t.gives(1013, t.keep(1052, 'same', '{}'), '', 'but it finishes nothing');
SELECT t.gives(1013, 'SELECT x->>''state'' FROM jsonb_array_elements(my_joining()->0->''parts'') x WHERE x->>''part'' = ''contacts''', 'todo', 'that was never answered');

-- A trip starts from it
INSERT INTO team_trips (id, team_id, name, destination, starts_on, ends_on, status, officer_name, officer_phone, home_contact_name, home_contact_phone) VALUES (t.id(1060), t.id(1030), 'Cup', 'Perth', current_date + 5, current_date + 6, 'draft', 'O', '1', 'H', '2');
INSERT INTO team_trip_players (trip_id, player_id) VALUES (t.id(1060), t.id(1050)), (t.id(1060), t.id(1051));
UPDATE team_trips SET status = 'shared' WHERE id = t.id(1060);
SELECT t.gives(1011, format('SELECT concat_ws(''/'', o->>''going'', o->''reply''->>''contactOneName'', o->''reply''->>''medical'', o->''reply''->>''dietary'', o->''reply''->>''treatmentOk'') FROM jsonb_array_elements(open_trip(%L)->''own'') o', t.id(1060)), E'Mum/Asthma\nBlue inhaler/No nuts/true', 'a parent finds the reply filled in');
SELECT t.gives(1012, format('SELECT COALESCE(o->>''reply'', ''none'') FROM jsonb_array_elements(open_trip(%L)->''own'') o', t.id(1060)), 'none', 'Sam does not');
SELECT t.gives(1003, format('SELECT COALESCE(string_agg(o->>''details'', '',''), ''none'') FROM jsonb_array_elements(open_trip(%L)->''people'') o', t.id(1060)), 'none', 'and staff read a trip''s answers only once they are sent');
SELECT t.gives(1011, format('SELECT answer_trip(%L, %L, true, false, ''Aunt'', ''07700 900999'')::text', t.id(1060), t.id(1050)), '', 'they can send something else');
SELECT t.gives(1011, format('SELECT concat_ws(''/'', o->>''going'', o->''reply''->>''contactOneName'', o->''reply''->>''medical'') FROM jsonb_array_elements(open_trip(%L)->''own'') o', t.id(1060)), 'true/Aunt', 'and that is what stays');

-- Leaving
UPDATE players SET status = 'left', leave_date = current_date - 10 WHERE id = t.id(1050);
SELECT clear_left_joining();
SELECT t.gives(1011, 'SELECT my_joining()::text', '[]', 'somebody who has left is asked nothing');
SELECT t.gives(1003, format('SELECT player_joining_card(%L)::text', t.id(1050)), 'error: not_allowed', 'and staff lose sight of it at once');
UPDATE players SET leave_date = current_date - 29 WHERE id = t.id(1050);
SELECT clear_left_joining();
SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM player_joining WHERE player_id = t.id(1050)) AND EXISTS (SELECT 1 FROM player_joining WHERE player_id = t.id(1052)) THEN t.gives(0, 'SELECT 1::text', '1', 'it is deleted after 28 days, and nobody else''s') ELSE t.gives(0, 'SELECT 0::text', '1', 'it is deleted after 28 days, and nobody else''s') END;
SELECT count(*) || ' joining form checks passed' FROM t.passed;
