-- Follows last_admin.sql. The academies here already hold concerns numbered in one long line.
TRUNCATE t.passed;
CREATE TEMP TABLE two AS SELECT id, row_number() OVER (ORDER BY id) AS n FROM academies LIMIT 2;
SELECT t.same(count(*)::text, '0', 'every academy counts from 1 with no gaps') FROM (SELECT number, row_number() OVER (PARTITION BY academy_id ORDER BY number) AS n FROM academy_concerns) q WHERE number <> n;
INSERT INTO academy_concerns (academy_id, about, body, reporter_name) SELECT id, 'A visitor', 'Made up', 'Test' FROM two, generate_series(1, 3) ORDER BY 1;
SELECT t.same(count(*)::text, '0', 'and still does as more come in') FROM (SELECT number, row_number() OVER (PARTITION BY academy_id ORDER BY number) AS n FROM academy_concerns) q WHERE number <> n;
SELECT t.same((count(*) >= 2)::text, 'true', 'two academies each have a Concern 1') FROM academy_concerns WHERE number = 1;
SELECT count(*) || ' concern number checks passed' FROM t.passed;
