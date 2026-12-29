-- Follows photos.sql in the same database. 3 coaches team A (session 703), 7 is a parent there, 9 a stranger.
TRUNCATE t.passed;
SELECT t.gives(3, format('INSERT INTO session_care (event_id, warm_up, warm_up_plan) VALUES (%L, ''own'', ''Tag in pairs'') ON CONFLICT (event_id) DO UPDATE SET warm_up = ''own'', warm_up_plan = excluded.warm_up_plan RETURNING warm_up_plan', t.id(703)), 'Tag in pairs', 'a coach writes the team''s own warm-up');
SELECT t.gives(7, format('INSERT INTO session_care (event_id, warm_up, warm_up_plan) VALUES (%L, ''own'', ''Mine'') RETURNING ''in''', t.id(703)), 'error: new row violates', 'a parent cannot');
SELECT t.gives(3, format('INSERT INTO session_care (event_id, warm_up, warm_up_plan) VALUES (%L, ''own'', repeat(''x'', 1001)) RETURNING ''in''', t.id(703)), 'error: new row for relation "session_c', 'nor can it run to pages');
SELECT CASE WHEN (SELECT column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'teams' AND column_name = 'name_display_option') LIKE '%firstName%' THEN 'ok' ELSE 'FAILED' END || ' new teams start from first names';
SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM teams WHERE name_display_option::text IS DISTINCT FROM 'firstName') THEN 'ok' ELSE 'FAILED' END || ' and so do those already there';
SELECT CASE WHEN (SELECT bool_and(lineup_shared IS NULL) FROM events) THEN 'ok' ELSE 'FAILED' END || ' every match still follows its team''s settings';
