-- Follows demo_yes.sql. 976 runs club 100, 974 manages team A (200), 4 is its physio, who can look but not change, 7 is a parent of 301, 972 is the adult player 9393, 9801 runs another club.
TRUNCATE t.passed; DELETE FROM t.ids;
SELECT t.can(7, format('answer_permission(%L, ''tracker'', true, true)', t.id(301)), 'a yes to a tracker');
SELECT t.can(972, format('answer_permission(%L, ''tracker'', true, false)', t.id(9393)), 'and the adult''s');
UPDATE players SET date_of_birth = current_date - 5200 WHERE id = t.id(301);
INSERT INTO tracker_connections (club_id, agreed_by_name) VALUES (t.id(100), 'Club') ON CONFLICT DO NOTHING;
INSERT INTO tracker_links (club_id, outside_id, outside_name, team_id) VALUES (t.id(100), 'pd-a', 'KV', t.id(200)) ON CONFLICT DO NOTHING;
DELETE FROM tracker_people; INSERT INTO tracker_people (team_id, outside_id, outside_name, player_id, checked) VALUES (t.id(200), 'a1', 'One', t.id(301), true), (t.id(200), 'a2', 'Two', t.id(9393), true);
INSERT INTO tracker_sessions (id, team_id, day, label, supplier, imported_by_name, from_connection, is_match, outside_id, detail_state) VALUES (t.id(9900), t.id(200), current_date - 1, 'v Rovers', 'playerdata', 'Coach', true, true, 'm1', 'wanted');
INSERT INTO tracker_numbers (session_id, player_id, distance_m, high_speed_m, sprints) VALUES (t.id(9900), t.id(301), 6000, 300, 8), (t.id(9900), t.id(9393), 7000, 500, 12);

-- Nothing is reached directly, and nobody without a part in the team opens anything.
SELECT t.gives(p, 'SELECT count(*)::text FROM ' || x, 'error: permission denied', 'person ' || p || ' cannot read ' || x) FROM unnest(ARRAY[0, 7, 974, 976]) p, unnest(ARRAY['tracker_detail', 'tracker_ground', 'tracker_pairs', 'tracker_questions']) x;
SELECT t.no(p, f, 'permission denied', 'person ' || p || ' cannot call ' || f) FROM unnest(ARRAY[0, 7, 974]) p, unnest(ARRAY[format('may_show_position(%L)', t.id(301)), format('family_report(%L, %L)', t.id(9900), t.id(301))]) f;
CREATE FUNCTION t.detail(extra jsonb DEFAULT '{}') RETURNS text LANGUAGE sql AS $$ SELECT format('save_tracker_detail(%L, %L)', t.id(9900), jsonb_build_object('state', 'here', 'done', true, 'spells', '[{"part":1,"minutes":10},{"part":2,"minutes":10}]'::jsonb,
  'people', jsonb_build_array(jsonb_build_object('player', t.id(301), 'minutes', 55, 'bands', '[3000,2000,700,200,100]'::jsonb, 'pace', '[900,800]'::jsonb), jsonb_build_object('player', t.id(9393), 'minutes', null, 'bands', null, 'pace', null), jsonb_build_object('player', t.id(9999), 'minutes', 9, 'bands', null, 'pace', null)),
  'ground', (SELECT jsonb_agg(jsonb_build_object('player', p, 'part', part, 'squares', (SELECT jsonb_agg(CASE WHEN at = 5 THEN 300 ELSE 0 END ORDER BY at) FROM generate_series(1, 384) at))) FROM unnest(ARRAY[t.id(301), t.id(9393)]) p, generate_series(1, 2) part),
  'pairs', jsonb_build_array(jsonb_build_object('one', t.id(9393), 'two', t.id(301), 'part', 1, 'seconds', 300, 'apart', 14.2))) || extra) $$;
SELECT t.no(p, f, 'not_allowed', 'person ' || p || ' cannot ' || left(f, 28)) FROM unnest(ARRAY[7, 976, 9801]) p, unnest(ARRAY[format('start_tracker_detail(%L, false)', t.id(9900)), t.detail(), format('open_tracker_report(%L)', t.id(9900)), format('turn_tracker_part(%L, 1)', t.id(9900)), format('ask_tracker_question(%L, %L, ''Why?'')', t.id(9900), t.id(301)), format('preview_family_report(%L, %L)', t.id(9900), t.id(301))]) f;
SELECT t.no(4, f, 'not_allowed', 'the physio cannot ' || left(f, 28)) FROM unnest(ARRAY[format('start_tracker_detail(%L, false)', t.id(9900)), t.detail(), format('turn_tracker_part(%L, 1)', t.id(9900)), format('ask_tracker_question(%L, %L, ''Why?'')', t.id(9900), t.id(301))]) f;
SELECT t.gives(4, format('SELECT open_tracker_report(%L)->>''id''', t.id(9900)), t.id(9900)::text, 'but can look');

-- The club, and then each family.
CREATE FUNCTION t.club(positions text) RETURNS text LANGUAGE sql AS $$ SELECT format('save_club_media(%L, ''scotland'', false, true, false, current_date, ''DPO'', %s)', t.id(100), positions) $$;
CREATE FUNCTION t.asks(path text) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT start_tracker_detail(%L, true)#>>%L', t.id(9900), path) $$;
CREATE FUNCTION t.again() RETURNS void LANGUAGE sql AS $$ UPDATE tracker_sessions SET detail_tried_at = NULL $$;
SELECT t.gives(974, t.asks('{positions}'), 'false', 'positions aren''t asked for before the club says so');
SELECT t.gives(974, t.asks('{club}'), NULL, 'nor is anything asked twice in a moment');
SELECT t.no(974, t.club('true'), 'not_allowed', 'a manager cannot switch heat maps on');
SELECT t.can(976, t.club('true'), 'the club does');
SELECT t.can(976, t.club('NULL'), 'an older page saves without saying');
SELECT t.gives(976, format('SELECT open_club_media(%L)->>''positionsOn''', t.id(100)), 'true', 'and changes nothing');
SELECT t.again();
SELECT t.gives(974, format('SELECT string_agg(x->>''position'', '','') FROM jsonb_array_elements(start_tracker_detail(%L, false)->''people'') x', t.id(9900)), 'false,false', 'a yes to a tracker is not a yes to this');
SELECT t.gives(7, 'SELECT string_agg(k->>''kind'', '','') FROM jsonb_array_elements(my_family_media()) c, jsonb_array_elements(c->''permissions'') k WHERE c->>''player'' = ''' || t.id(301) || '''', 'filming,tracker,position,outside', 'the family is asked by itself');
SELECT t.can(974, t.detail(), 'what comes in without permission');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_tracker_report(%L)->''squares'')::text', t.id(9900)), '0', 'has no heat map kept');
SELECT t.gives(974, format('SELECT concat_ws('' '', r->>''wanted'', (SELECT max(x#>>''{bands,4}'') FROM jsonb_array_elements(r->''players'') x), r#>>''{spells,1,part}'') FROM (SELECT open_tracker_report(%L) r) q', t.id(9900)), 'false 100.0 2', 'the rest is kept');
SELECT t.gives(974, format('SELECT string_agg(coalesce(r->>''minutes'', ''none''), '','' ORDER BY r->>''minutes'') FROM jsonb_array_elements(open_team_media(%L)#>''{sessions,0,rows}'') r', t.id(200)), '55.0,none', 'PlayerData''s minutes fill a gap');
SELECT t.no(7, format('answer_permission(%L, ''position'', true, false)', t.id(301)), 'ask_the_child', 'the child is asked too');
SELECT t.can(7, format('answer_permission(%L, ''position'', true, true)', t.id(301)), 'the family says yes');
SELECT t.can(974, t.detail(), 'the next time');
SELECT t.gives(974, format('SELECT concat(jsonb_array_length(r->''squares''), '' '', jsonb_array_length(r->''pairs'')) FROM (SELECT open_tracker_report(%L) r) q', t.id(9900)), '2 0', 'theirs is kept, and nothing about the one who hasn''t');
SELECT t.can(972, format('answer_permission(%L, ''position'', true, false)', t.id(9393)), 'the adult says yes');
SELECT t.can(974, t.detail(), 'and now');
SELECT t.gives(974, format('SELECT concat(jsonb_array_length(r->''squares''), '' '', r#>>''{pairs,0,apart}'') FROM (SELECT open_tracker_report(%L) r) q', t.id(9900)), '4 14.2', 'both are, and how far apart');
SELECT t.no(974, t.detail(jsonb_build_object('ground', jsonb_build_array(jsonb_build_object('player', t.id(301), 'part', 1, 'squares', '[1,2,3]'::jsonb)))), 'new row for relation "tracker_ground" violates', 'a heat map has every square');

-- Turning a half round.
SELECT t.gives(974, format('SELECT concat_ws('' '', r#>>''{squares,0,squares,4}'', r#>>''{squares,0,squares,379}'') FROM (SELECT open_tracker_report(%L) r) q', t.id(9900)), '300 0', 'the busiest square is where it was');
SELECT t.can(974, format('turn_tracker_part(%L, 1)', t.id(9900)), 'a coach turns it');
SELECT t.gives(974, format('SELECT string_agg(s->''squares''->>379, '','' ORDER BY s->>''part'') FROM jsonb_array_elements(open_tracker_report(%L)->''squares'') s WHERE s->>''player'' = %L', t.id(9900), t.id(301)), '300,0', 'the first half is turned and the second isn''t');

-- Families.
CREATE FUNCTION t.sees(path text, player int DEFAULT 301) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT open_my_tracker_report(%L, %L)#>>%L', t.id(9900), t.id(player), path) $$;
SELECT t.can(974, format('ask_tracker_question(%L, %L, ''When did you find space?'')', t.id(9900), t.id(301)), 'the manager asks something');
SELECT t.gives(7, t.sees('{name}'), 'error: not_allowed', 'nothing is open before it is shared');
SELECT t.no(7, format('answer_tracker_question(%L, %L, ''Late on'')', t.id(9900), t.id(301)), 'not_allowed', 'nor answered');
SELECT t.can(974, format('save_team_sharing(%L, ''manager'', true, false, true, true, false, false, false)', t.id(200)), 'distance and speed are for families, heat maps not');
SELECT t.gives(974, format('SELECT jsonb_array_length(preview_family_report(%L, %L)->''squares'')::text', t.id(9900), t.id(301)), '0', 'staff see it as the family will');
SELECT t.can(974, format('share_tracker(%L, true)', t.id(9900)), 'it is shared');
SELECT t.gives(7, t.sees('{numbers,0,distance}'), '6000.0', 'the family sees the distance');
SELECT t.gives(7, t.sees('{numbers,0,sprints}'), NULL, 'not the sprints');
SELECT t.gives(7, t.sees('{squares,0}'), NULL, 'nor the heat map');
SELECT t.gives(7, t.sees('{bands,4}'), '100.0', 'speed, at 14');
UPDATE players SET date_of_birth = current_date - 4500 WHERE id = t.id(301);
SELECT t.gives(7, t.sees('{bands}'), NULL, 'and never under 13');
SELECT t.can(974, format('save_team_sharing(%L, ''manager'', true, true, true, true, false, false, true)', t.id(200)), 'the manager opens heat maps');
SELECT t.can(974, format('save_team_sharing(%L, ''manager'', true, true, true, true, false, false)', t.id(200)), 'an older page saves without saying');
SELECT t.gives(7, format('SELECT jsonb_array_length(open_my_tracker_report(%L, %L)->''squares'')::text', t.id(9900), t.id(301)), '2', 'the family sees their own');
SELECT t.gives(p, t.sees('{name}', player), 'error: not_allowed', 'person ' || p || ' cannot open player ' || player) FROM (VALUES (7, 9393), (972, 301), (974, 301), (9801, 301)) v(p, player);
SELECT t.gives(0, t.sees('{name}'), 'error: permission denied', 'nor anybody signed out');
SELECT t.can(7, format('answer_tracker_question(%L, %L, ''Late on'')', t.id(9900), t.id(301)), 'the family answers');
SELECT t.no(972, format('answer_tracker_question(%L, %L, ''Me'')', t.id(9900), t.id(301)), 'not_allowed', 'nobody else does');
SELECT t.gives(974, format('SELECT open_tracker_report(%L)#>>''{questions,0,answer}''', t.id(9900)), 'Late on', 'the manager reads it');
SELECT t.can(974, format('ask_tracker_question(%L, %L, ''Something else?'')', t.id(9900), t.id(301)), 'a new question');
SELECT t.gives(974, format('SELECT open_tracker_report(%L)#>>''{questions,0,answer}''', t.id(9900)), NULL, 'clears the answer to the old one');
SELECT t.can(974, format('ask_tracker_question(%L, %L, '' '')', t.id(9900), t.id(301)), 'an empty one');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_tracker_report(%L)->''questions'')::text', t.id(9900)), '0', 'takes it away');

-- A no, and the club's own.
BEGIN;
SELECT t.can(7, format('answer_permission(%L, ''position'', false, false)', t.id(301)), 'the family says no to heat maps');
SELECT t.gives(974, format('SELECT concat(jsonb_array_length(r->''squares''), jsonb_array_length(r->''pairs'')) FROM (SELECT open_tracker_report(%L) r) q', t.id(9900)), '20', 'theirs go, with how far they were from anybody');
SELECT t.gives(7, t.sees('{numbers,0,distance}'), '6000.0', 'their numbers stay');
ROLLBACK;
BEGIN;
SELECT t.can(7, format('answer_permission(%L, ''tracker'', false, false)', t.id(301)), 'the family says no to a tracker');
DO $$ BEGIN IF (SELECT count(*) FROM tracker_ground WHERE player_id = t.id(301)) + (SELECT count(*) FROM tracker_detail WHERE player_id = t.id(301)) + (SELECT count(*) FROM tracker_pairs) + (SELECT count(*) FROM tracker_questions) > 0 THEN RAISE EXCEPTION 'something was left behind'; END IF; INSERT INTO t.passed VALUES ('everything goes'); END $$;
ROLLBACK;
SELECT t.can(976, t.club('false'), 'the club switches heat maps off');
DO $$ BEGIN IF (SELECT count(*) FROM tracker_ground) + (SELECT count(*) FROM tracker_pairs) > 0 THEN RAISE EXCEPTION 'heat maps were left behind'; END IF; INSERT INTO t.passed VALUES ('and they are all deleted'); END $$;
SELECT t.can(974, t.detail(), 'sending them again');
SELECT t.gives(974, format('SELECT jsonb_array_length(open_tracker_report(%L)->''squares'')::text', t.id(9900)), '0', 'keeps none');
SELECT count(*) || ' performance and heat map checks passed' FROM t.passed;
