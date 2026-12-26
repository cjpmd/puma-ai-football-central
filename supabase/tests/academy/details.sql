-- Follows details_before.sql and the migration. 3 coach of A, 7 parent of p1 and in team A, 8 p1 himself, 9 stranger, 10 global admin, 12 club admin, 31 coach of team C.
TRUNCATE t.passed;
SELECT t.gives(p, 'SELECT count(' || x || ')::text FROM players', 'error: permission denied', 'person ' || p || ' cannot read ' || x || ' from the record') FROM unnest(ARRAY[0, 3, 7, 9, 10]) p, unnest(ARRAY['date_of_birth', 'comments', 'objectives', 'leave_comments']) x;
SELECT t.gives(3, 'SELECT count(*)::text FROM (SELECT * FROM players) x', 'error: permission denied', 'nor by asking for everything');
SELECT t.gives(0, 'SELECT count(name)::text FROM players', '0', 'signed out, no player and no error');
SELECT t.gives(7, format('SELECT name FROM players WHERE id = %L', t.id(411)), 'Jamie Kerr', 'a parent still sees the squad');
SELECT t.gives(3, format('UPDATE players SET comments = comments WHERE id = %L RETURNING id::text', t.id(301)), 'error: permission denied', 'a change cannot read it back either');
SELECT t.gives(p, format('SELECT concat_ws(''/'', date_of_birth, comments->0->>''text'', objectives->0->>''title'', leave_comments) FROM player_details(ARRAY[%L]::uuid[])', t.id(301)), want, 'person ' || p || ' and p1''s details')
  FROM (VALUES (3, '2012-11-20/Works hard/Left foot/Moved away'), (10, '2012-11-20/Works hard/Left foot/Moved away'), (12, '2012-11-20/Works hard/Left foot/Moved away'), (7, '2012-11-20/Works hard/Left foot'), (8, '2012-11-20/Works hard/Left foot'), (9, NULL), (31, NULL)) v(p, want);
UPDATE user_players SET player_id = t.id(306) WHERE user_id = t.id(7) AND player_id = t.id(411);
SELECT t.rows(7, format('SELECT 1 FROM player_details(ARRAY[%L, %L, %L]::uuid[])', t.id(301), t.id(411), t.id(302)), 1, 'asked about a whole squad, a parent gets their own child');
SELECT t.rows(3, 'SELECT 1 FROM player_details((SELECT array_agg(id) FROM players))', (SELECT count(*)::int FROM players WHERE team_id IN (t.id(200), t.id(203))), 'and a coach their own teams');
SELECT t.gives(0, format('SELECT count(*)::text FROM player_details(ARRAY[%L]::uuid[])', t.id(301)), 'error: permission denied', 'signed out, nothing');
SELECT t.gives(3, format('UPDATE players SET date_of_birth = ''2012-11-21'', comments = ''[{"text": "New"}]'' WHERE id = %L RETURNING name', t.id(301)), 'Jamie K', 'the staff still write them');
SELECT t.gives(7, format('SELECT concat_ws(''/'', date_of_birth, comments->0->>''text'') FROM player_details(ARRAY[%L]::uuid[])', t.id(301)), '2012-11-21/New', 'and the family reads them');
SELECT t.gives(7, format('UPDATE players SET date_of_birth = ''2000-01-01'' WHERE id = %L RETURNING name', t.id(301)), 'error: Only the team', 'a family still cannot change them');
SELECT t.gives(7, format('UPDATE players SET play_style = ''y'' WHERE id = %L RETURNING play_style', t.id(301)), 'y', 'but still changes the card');
SELECT t.gives(3, format('INSERT INTO players (team_id, name, squad_number, date_of_birth) VALUES (%L, ''Another'', 79, ''2012-05-05'') RETURNING name', t.id(200)), 'Another', 'a player is still added');
SELECT t.gives(7, format('SELECT answers_for_player(%L)::text', t.id(301)), 'true', 'the database''s own rules still know who is under 18');
SELECT count(*) || ' player detail checks passed' FROM t.passed;
