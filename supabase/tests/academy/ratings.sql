-- Follows ratings_before.sql and the migration. 3 coach of A, 7 parent of p1 and in team A, 8 p1 himself, 9 stranger, 10 global admin, 31 coach of team C.
TRUNCATE t.passed;
SELECT t.gives(p, 'SELECT count(' || x || ')::text FROM players', 'error: permission denied', 'person ' || p || ' cannot read ' || x || ' from the record') FROM unnest(ARRAY[0, 3, 7, 9, 10]) p, unnest(ARRAY['attributes', 'performance_summary', 'date_of_birth', 'comments']) x;
SELECT t.gives(p, format('SELECT concat_ws(''/'', attributes->0->>''value'', performance_summary->>''status'', comments->0->>''text'', leave_comments) FROM player_details(ARRAY[%L]::uuid[])', t.id(301)), want, 'person ' || p || ' and p1''s ratings')
  FROM (VALUES (3, '7/injured/New/Moved away'), (10, '7/injured/New/Moved away'), (7, '7/injured/New'), (8, '7/injured/New'), (9, NULL), (31, NULL)) v(p, want);
SELECT t.rows(7, format('SELECT 1 FROM player_details(ARRAY[%L, %L]::uuid[])', t.id(301), t.id(411)), 1, 'a parent gets their own child''s only');
SELECT t.rows(p, 'SELECT 1 FROM player_attribute_history', n, 'person ' || p || ' sees ' || n || ' past ratings') FROM (VALUES (3, 2), (7, 1), (8, 1), (9, 0), (10, 3), (31, 1), (0, 0)) v(p, n);
SELECT t.gives(3, format('INSERT INTO player_attribute_history (player_id, attribute_name, value) VALUES (%L, ''Pace'', 8) RETURNING ''in''', t.id(301)), 'in', 'the staff still record one');
SELECT t.gives(7, format('INSERT INTO player_attribute_history (player_id, attribute_name, value) VALUES (%L, ''Pace'', 10) RETURNING ''in''', t.id(301)), 'error: new row violates', 'a family does not');
SELECT t.gives(3, format('UPDATE players SET attributes = ''[{"name": "Pace", "value": 8}]'' WHERE id = %L RETURNING name', t.id(301)), 'Jamie K', 'the staff still rate a player');
SELECT t.gives(7, format('UPDATE players SET attributes = ''[]'' WHERE id = %L RETURNING name', t.id(301)), 'error: Only the team', 'a family does not');
SELECT t.gives(7, 'SELECT (count(*) > 1)::text FROM players', 'true', 'and still sees the squad');
SELECT count(*) || ' player rating checks passed' FROM t.passed;
