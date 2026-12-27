-- Follows scouting.sql in the same database. 1 head, 2 coach, 4 physio, 9 stranger, 12 an admin of a club with no academy yet.
DELETE FROM t.passed;
CREATE FUNCTION t.academy(sets text) RETURNS text LANGUAGE sql AS $$ SELECT 'UPDATE academies SET ' || sets || ' WHERE id = (SELECT id FROM t.a) RETURNING framework || '' '' || COALESCE(level, ''none'')' $$;
CREATE FUNCTION t.down() RETURNS text LANGUAGE sql AS $$ SELECT format('INSERT INTO academy_play_down (player_id) VALUES (%L) RETURNING ''in''', t.id(301)) $$;
CREATE FUNCTION t.quarter() RETURNS text LANGUAGE sql AS $$ SELECT format('SELECT quarter::text FROM academy_ages((SELECT id FROM t.a)) WHERE player_id = %L', t.id(301)) $$;
UPDATE user_academies SET ends_on = NULL; UPDATE academies SET growth_enabled = true, dpia_signed_on = current_date, dpia_signed_by = 'DPO' WHERE id = (SELECT id FROM t.a);
INSERT INTO clubs VALUES (t.id(109), 'New club'); INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(12), t.id(109), 'club_admin');

-- Scotland, as it was
SELECT t.gives(1, t.academy('framework = ''cas'', level = ''elite'''), 'cas elite', 'a rulebook and one of its levels go in together');
SELECT t.gives(1, t.academy('level = ''category1'''), 'error: level_unknown', 'an English category means nothing in Scotland');
SELECT t.gives(2, t.quarter(), '4', 'November is the last quarter of a year that starts in January');
SELECT t.gives(4, t.down(), 'in', 'an application to the Scottish FA is recorded');

-- England
SELECT t.gives(1, t.academy('framework = ''eppp'''), 'eppp none', 'a Scottish level is dropped');
SELECT t.gives(1, t.academy('level = ''elite'''), 'error: level_unknown', 'and cannot come back');
SELECT t.gives(1, t.academy('level = ''category1'''), 'eppp category1', 'a category can be chosen');
SELECT t.gives(1, t.academy('framework = ''cas'', level = ''category2'''), 'error: level_unknown', 'nor does a category go to Scotland');
SELECT t.gives(2, t.quarter(), '1', 'November is the first quarter of a year that starts in September');
SELECT t.gives(0, 'SELECT count(*)::text FROM academy_ages(NULL)', 'error: permission denied', 'nobody signed out reads ages');
SELECT t.rows(9, 'SELECT * FROM academy_ages((SELECT id FROM t.a))', 0, 'nor a stranger');
SELECT t.gives(4, t.down(), 'error: no_play_down_rule', 'nothing is recorded under a rule that was not found');
UPDATE players SET date_of_birth = d FROM (VALUES (301, '2012-09-01'::date)) v(p, d) WHERE id = t.id(p);
SELECT t.gives(2, t.quarter(), '1', '1 September is the oldest');
UPDATE players SET date_of_birth = '2012-08-31' WHERE id = t.id(301);
SELECT t.gives(2, t.quarter(), '4', '31 August the youngest');
UPDATE players SET date_of_birth = '2012-02-29' WHERE id = t.id(301);
SELECT t.gives(2, t.quarter(), '2', 'February the second quarter');

-- Standards
SELECT t.gives(1, format('SELECT count(*)::text FROM academy_standards WHERE framework = ''eppp'' AND level = %L AND season = ''2026/27''', l), n, l || ' has its own standards')
FROM (VALUES ('category1', '32'), ('category2', '31'), ('category3', '31'), ('category4', '25')) v(l, n);
SELECT t.gives(1, 'SELECT count(*)::text FROM academy_standards s WHERE NOT EXISTS (SELECT 1 FROM academy_rulebooks r, jsonb_array_elements(r.levels) l WHERE r.framework = s.framework AND r.season = s.season AND l->>''value'' = s.level)', '0', 'every standard belongs to a level and season somebody can see');
SELECT t.gives(1, 'SELECT count(*)::text FROM academy_standards WHERE framework = ''cas''', '57', 'Scotland keeps its own');
SELECT t.gives(1, 'INSERT INTO academy_evidence (academy_id, standard_id, summary) SELECT a.id, s.id, ''Board minutes'' FROM t.a a, academy_standards s WHERE s.framework = ''eppp'' AND s.level = ''category1'' AND s.code = ''34'' RETURNING ''in''', 'in', 'the head records evidence');
SELECT t.gives(2, 'SELECT count(*)::text FROM academy_evidence', '0', 'which a coach does not see');
SELECT t.gives(1, 'UPDATE academy_rulebooks SET play_down_by = ''Me'' RETURNING ''changed''', 'error: permission denied', 'nobody edits the rules from the app');

-- A new academy
SELECT t.gives(12, format('SELECT create_academy(%L, ''Again'', ''elite'', ''eppp'')::text', t.id(109)), 'error: level_unknown', 'a new academy cannot mix two nations');
SELECT t.gives(12, format('SELECT (create_academy(%L, ''New'', ''category3'', ''eppp'') IS NOT NULL)::text', t.id(109)), 'true', 'one starts in England with its category');
SELECT t.gives(12, 'SELECT level FROM academies WHERE name = ''New''', 'category3', 'which it keeps');
SELECT t.gives(p, 'SELECT academy_level_known(''cas'', ''elite'')::text', 'error: permission denied', 'person ' || p || ' cannot ask the lookup') FROM unnest(ARRAY[0, 1, 9]) p;
SELECT count(*) || ' England checks passed' FROM t.passed;
