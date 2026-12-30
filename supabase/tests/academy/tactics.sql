-- Follows hidden_lineups_before.sql, which says who is who: 51 coach, 52 parent, 53 player, 54 parent of a child called up,
-- 55 a member with no part, 56 a stranger, 57 parent and player, 58 staff by name only.
TRUNCATE t.passed;
INSERT INTO tactics (id, team_id, name, board, created_by) VALUES (t.id(5901), t.id(551), 'High press', '{"v":1}', t.id(51));
SELECT t.rows(51, 'SELECT 1 FROM tactics', 1, 'the coach reads the team''s tactics');
SELECT t.rows(p, 'SELECT 1 FROM tactics', 0, 'person ' || p || ' does not') FROM unnest(ARRAY[52, 53, 54, 55, 56, 57, 58]) p;
INSERT INTO event_tactics (id, event_id, name, board, created_by) VALUES (t.id(5911), t.id(5702), 'High press', '{"v":1}', t.id(51)), (t.id(5912), t.id(5702), 'Their corner', '{"v":1}', t.id(51));
SELECT t.rows(p, 'SELECT 1 FROM event_tactics', 2, 'staff ' || p || ' read the match''s tactics') FROM unnest(ARRAY[51, 58]) p;
SELECT t.rows(p, 'SELECT 1 FROM event_tactics', 0, 'nothing is shared to begin with, person ' || p) FROM unnest(ARRAY[52, 53, 54, 55, 56, 57]) p;
UPDATE event_tactics SET shared = true WHERE id = t.id(5911);
SELECT t.gives(p, 'SELECT string_agg(name, '','') FROM event_tactics', 'High press', 'person ' || p || ' sees the one that is shared, and only that') FROM unnest(ARRAY[52, 53, 54, 57]) p;
SELECT t.rows(p, 'SELECT 1 FROM event_tactics', 0, 'person ' || p || ' never does') FROM unnest(ARRAY[55, 56]) p;
UPDATE events SET tactics_from = 'evening' WHERE id = t.id(5702);
SELECT t.rows(p, 'SELECT 1 FROM event_tactics', 0, 'not before the evening before, person ' || p) FROM unnest(ARRAY[52, 53, 54]) p;
SELECT t.rows(51, 'SELECT 1 FROM event_tactics', 2, 'the coach still does');
UPDATE events SET date = (now() AT TIME ZONE 'Europe/London')::date WHERE id = t.id(5702);
SELECT t.rows(52, 'SELECT 1 FROM event_tactics', 1, 'seen on the day itself');
UPDATE events SET tactics_from = 'meeting', date = (now() AT TIME ZONE 'Europe/London')::date + 1, meeting_time = '09:00' WHERE id = t.id(5702);
SELECT t.rows(52, 'SELECT 1 FROM event_tactics', 0, 'not before the meeting time');
UPDATE events SET date = (now() AT TIME ZONE 'Europe/London')::date - 1 WHERE id = t.id(5702);
SELECT t.rows(52, 'SELECT 1 FROM event_tactics', 1, 'seen after it');
-- Changing: only whoever runs the team. A change that touches nothing gives no rows; an addition is refused.
SELECT t.rows(p, format('UPDATE event_tactics SET shared = true WHERE id = %L RETURNING 1', t.id(5912)), 0, 'person ' || p || ' cannot share') FROM unnest(ARRAY[52, 53, 55, 56, 58]) p;
SELECT t.rows(p, format('DELETE FROM event_tactics WHERE id = %L RETURNING 1', t.id(5911)), 0, 'person ' || p || ' cannot take one out') FROM unnest(ARRAY[52, 53, 56, 58]) p;
SELECT t.rows(p, format('UPDATE tactics SET name = ''x'' WHERE id = %L RETURNING 1', t.id(5901)), 0, 'person ' || p || ' cannot change the original') FROM unnest(ARRAY[52, 53, 56, 58]) p;
SELECT t.rows(51, format('INSERT INTO event_tactics (event_id, name, board) VALUES (%L, ''Low block'', ''{}'') RETURNING shared', t.id(5702)), 1, 'the coach adds one');
SELECT t.gives(51, format('INSERT INTO event_tactics (event_id, name, board) VALUES (%L, ''Low block'', ''{}'') RETURNING shared::text', t.id(5702)), 'false', 'and it starts with the coaches');
DO $do$ DECLARE p int; ok boolean; BEGIN FOREACH p IN ARRAY ARRAY[52, 53, 56, 58] LOOP
  ok := false;
  BEGIN PERFORM t.rows(p, format('INSERT INTO event_tactics (event_id, name, board) VALUES (%L, ''x'', ''{}'') RETURNING 1', t.id(5702)), 1, 'must be refused'); EXCEPTION WHEN OTHERS THEN ok := SQLERRM LIKE '%row-level security%'; END;
  IF NOT ok THEN RAISE EXCEPTION 'person % could add a tactic', p; END IF;
END LOOP; END $do$;
SELECT count(*) || ' tactics checks passed' FROM t.passed;
