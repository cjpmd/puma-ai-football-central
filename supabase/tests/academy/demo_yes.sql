-- Follows playerdata.sql. Invented players can count as having a yes, and nobody else can.
TRUNCATE t.passed;
CREATE FUNCTION t.demo(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('de300000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
INSERT INTO players (id, team_id, name, date_of_birth) VALUES (t.demo(1), t.id(200), 'Demo Child', current_date - 5000), (t.demo(2), t.id(200), 'Demo Adult', current_date - 7500), (t.demo(3), t.id(200), 'Demo Waiting', current_date - 5000);
INSERT INTO demo_tracker_yes VALUES (t.demo(1)), (t.demo(2));
DO $$ BEGIN
  BEGIN INSERT INTO demo_tracker_yes VALUES (t.id(301)); RAISE EXCEPTION 'a real player was let in'; EXCEPTION WHEN check_violation THEN NULL; END;
  INSERT INTO t.passed VALUES ('a real player cannot be listed');
END $$;
SELECT t.gives(p, 'SELECT count(*)::text FROM demo_tracker_yes', 'error: permission denied', 'person ' || p || ' cannot read it') FROM unnest(ARRAY[0, 7, 974]) p;
CREATE FUNCTION t.state(n uuid, kind text) RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT x->>%L FROM jsonb_array_elements(open_team_media(%L)->''players'') x WHERE x->>''id'' = %L', kind, t.id(200), n) $$;
SELECT t.gives(974, t.state(n, kind), want, what) FROM (VALUES (t.demo(1), 'tracker', 'yes', 'a listed demo player counts as yes'), (t.demo(1), 'filming', 'waiting', 'for a tracker and nothing else'), (t.demo(2), 'tracker', 'waiting', 'an adult still answers alone'),
  (t.demo(3), 'tracker', 'waiting', 'one who isn''t listed still waits'), (t.id(301), 'tracker', 'no', 'a real family''s answer is as it was')) v(n, kind, want, what);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(7), t.demo(1), 'parent');
SELECT t.can(7, format('answer_permission(%L, ''tracker'', false, false)', t.demo(1)), 'somebody says no');
SELECT t.gives(974, t.state(t.demo(1), 'tracker'), 'no', 'and it wins');
SELECT count(*) || ' demo permission checks passed' FROM t.passed;
