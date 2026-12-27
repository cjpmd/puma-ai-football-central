-- Follows numbers_before.sql and both migrations.
TRUNCATE t.passed;
SELECT t.rows(p, 'SELECT 1 FROM event_player_stats', n, 'person ' || p || ' sees minutes for ' || n || ' players') FROM (VALUES (3, 2), (972, 2), (7, 1), (8, 1), (973, 1), (971, 0), (9, 0), (31, 0), (0, 0)) v(p, n);
SELECT t.gives(7, 'SELECT string_agg(player_id::text, '','') FROM event_player_stats', t.id(301)::text, 'the one a parent sees is their own child');
SELECT t.gives(p, 'SELECT count(match_stats)::text FROM players', 'error: permission denied', 'person ' || p || ' cannot read season totals from the record') FROM unnest(ARRAY[0, 3, 7, 9, 10]) p;
SELECT t.gives(p, format('SELECT string_agg(match_stats->>''totalMinutes'', '','') FROM player_details(ARRAY[%L, %L]::uuid[])', t.id(301), t.id(9390)), want, 'person ' || p || ' and season totals') FROM (VALUES (3, '90,90'), (10, '90,90'), (7, '90'), (8, '90'), (971, NULL), (9, NULL), (31, NULL)) v(p, want);
SELECT t.rows(p, 'SELECT 1 FROM ' || x, n, 'person ' || p || ' and ' || x) FROM (VALUES (3, 1), (7, 1), (971, 0), (9, 0)) v(p, n), unnest(ARRAY['fitness_test_result', 'training_load']) x;
SELECT t.gives(971, format('INSERT INTO fitness_test_result (player_id, test_date, test_name, value) VALUES (%L, current_date, ''10 m'', 1) RETURNING ''in''', t.id(301)), 'error: new row violates', 'a helper records no fitness test');
SELECT t.gives(3, format('INSERT INTO fitness_test_result (player_id, test_date, test_name, value) VALUES (%L, current_date, ''20 m'', 3) RETURNING ''in''', t.id(301)), 'in', 'a coach still does');
SELECT t.gives(3, format('UPDATE event_player_stats SET minutes_played = 45 WHERE player_id = %L RETURNING minutes_played::text', t.id(9390)), '45', 'a coach still changes minutes');
SELECT t.gives(3, format('UPDATE players SET match_stats = NULL WHERE id = %L RETURNING name', t.id(9390)), 'Team mate', 'a coach still clears totals when a player moves team');
SELECT t.gives(3, 'SELECT coalesce(to_regclass(''public.video_clip'')::text, ''gone'')', 'gone', 'the first clips table is gone');
SELECT count(*) || ' match number checks passed' FROM t.passed;
