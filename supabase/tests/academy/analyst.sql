-- Follows media.sql and 20270107100000_analyst_access.sql. 981 is the analyst for squad A.
TRUNCATE t.passed;
INSERT INTO auth.users (id) VALUES (t.id(981)); INSERT INTO profiles (id, name, email, roles) VALUES (t.id(981), 'Person 981', 'p981@x.test', ARRAY[]::text[]) ON CONFLICT DO NOTHING;
INSERT INTO user_academies (user_id, academy_id, team_ids, role) SELECT t.id(981), s.academy_id, ARRAY[s.team_id], 'analyst' FROM academy_squads s WHERE s.team_id = t.id(200);
CREATE FUNCTION t.academy() RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$ SELECT academy_id FROM public.academy_squads WHERE team_id = t.id(200) $$;
SELECT t.gives(981, 'SELECT (count(*) > 0)::text FROM ' || f, 'true', 'the analyst reads ' || f) FROM unnest(ARRAY['academy_players(t.academy())', 'academy_ages(t.academy())', 'academy_goals', 'academy_playing_time(t.academy(), current_date - 300)']) f;
SELECT t.gives(981, 'SELECT count(*)::text FROM academy_players(t.academy()) WHERE team_id <> t.id(200)', '0', 'and of that squad only');
SELECT t.gives(981, 'SELECT (count(*) >= 0)::text FROM ' || f, 'true', 'the analyst may ask for ' || f) FROM unnest(ARRAY['academy_tests(t.academy())', 'academy_load(t.academy())', 'academy_growth_list(t.academy())']) f;
SELECT t.gives(981, 'SELECT count(*)::text FROM ' || x, '0', 'the analyst reads nothing in ' || x) FROM unnest(ARRAY['academy_notes', 'academy_reviews', 'academy_review_voices', 'academy_futures', 'academy_milestones', 'academy_training_changes', 'academy_band_groups']) x;
SELECT t.gives(2, 'SELECT (count(*) > 0)::text FROM ' || x, 'true', 'though a coach does in ' || x) FROM unnest(ARRAY['academy_notes', 'academy_reviews']) x;
SELECT t.gives(981, format('INSERT INTO academy_notes (player_id, body, audience) VALUES (%L, ''X'', ''staff'') RETURNING ''in''', t.id(301)), 'error: new row violates', 'and writes no note');
SELECT t.gives(981, format('WITH x AS (UPDATE academy_goals SET title = ''Mine'' WHERE player_id = %L RETURNING 1) SELECT count(*)::text FROM x', t.id(301)), '0', 'nor changes a goal');
SELECT t.gives(981, 'SELECT works_with_player(t.id(301))::text', 'false', 'school, mind skills and check-ins stay shut');
SELECT t.gives(981, 'SELECT studies_academy_player(t.id(302))::text', 'false', 'another squad stays shut');
SELECT t.gives(981, t.look(981, 200, '{adds}'), 'true', 'the analyst adds video and numbers');
SELECT t.gives(p, 'SELECT studies_academy_player(t.id(301))::text', 'false', 'person ' || p || ' gains nothing') FROM unnest(ARRAY[4, 5, 6, 7, 8, 9, 976]) p;
SELECT count(*) || ' analyst checks passed' FROM t.passed;
