-- Follows 20270109120000_academy_keeps_an_admin.sql.
TRUNCATE t.passed;
CREATE TEMP TABLE k AS SELECT s.academy_id AS academy FROM academy_squads s WHERE s.team_id = t.id(200); GRANT SELECT ON k TO authenticated;
DELETE FROM user_academies ua USING k WHERE ua.academy_id = k.academy AND ua.role IN ('academy_admin', 'head_of_academy') AND ua.id NOT IN (SELECT id FROM user_academies u2 WHERE u2.academy_id = k.academy AND u2.role IN ('academy_admin', 'head_of_academy') AND u2.ends_on IS NULL ORDER BY u2.id LIMIT 1);
CREATE FUNCTION t.tries(q text) RETURNS text LANGUAGE plpgsql AS $$ BEGIN EXECUTE q; RAISE EXCEPTION 'done'; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM; END $$;
CREATE FUNCTION t.same(got text, want text, what text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '%: got % not %', what, got, want; END IF; INSERT INTO t.passed VALUES (what); END $$;
SELECT t.same(count(*)::text, '1', 'one administrator is left') FROM user_academies ua, k WHERE ua.academy_id = k.academy AND ua.role IN ('academy_admin', 'head_of_academy');
CREATE TEMP TABLE last AS SELECT ua.id, ua.user_id, ua.academy_id FROM user_academies ua, k WHERE ua.academy_id = k.academy AND ua.role IN ('academy_admin', 'head_of_academy');
SELECT t.same(t.tries(format(q, id)), 'last_academy_admin', q) FROM last, unnest(ARRAY['DELETE FROM user_academies WHERE id = %L', 'UPDATE user_academies SET role = ''scout'' WHERE id = %L', 'UPDATE user_academies SET ends_on = current_date + 30 WHERE id = %L']) q;
SELECT t.same(t.tries(format('DELETE FROM academies WHERE id = %L', academy_id)), 'done', 'an academy can still be closed') FROM last;
INSERT INTO user_academies (user_id, academy_id, role) SELECT t.id(9), academy_id, 'head_of_academy' FROM last;
SELECT t.same(t.tries(format('DELETE FROM user_academies WHERE id = %L', id)), 'done', 'one can leave when another stays') FROM last;
SELECT count(*) || ' last administrator checks passed' FROM t.passed;
