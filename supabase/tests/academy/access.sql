-- Each line signs in as someone and says what must be true. Any failure stops the run.
CREATE SCHEMA t; GRANT USAGE ON SCHEMA t TO anon, authenticated;
CREATE TABLE t.passed (what text);
CREATE FUNCTION t.id(n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
-- Runs a query as a person and compares its single answer.
CREATE FUNCTION t.gives(who int, q text, want text, what text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text; BEGIN
  PERFORM set_config('test.uid', CASE WHEN who = 0 THEN '' ELSE t.id(who)::text END, true);
  EXECUTE CASE WHEN who = 0 THEN 'SET LOCAL ROLE anon' ELSE 'SET LOCAL ROLE authenticated' END;
  BEGIN EXECUTE q INTO got; EXCEPTION WHEN OTHERS THEN got := 'error: ' || SQLERRM; END;
  RESET ROLE;
  IF got IS DISTINCT FROM want AND NOT (want LIKE 'error%' AND got LIKE want || '%') THEN RAISE EXCEPTION 'FAILED % : wanted %, got %', what, want, got; END IF;
  INSERT INTO t.passed VALUES (what);
END $$;
CREATE FUNCTION t.rows(who int, q text, want int, what text) RETURNS void LANGUAGE sql AS
  $$ SELECT t.gives(who, 'WITH x AS (' || q || ') SELECT count(*)::text FROM x', want::text, what) $$;

-- 1 head, 2 coach of A by academy role, 3 coach of A by team, 4 physio, 5 officer, 6 scout, 7 parent of p1, 8 p1 himself, 9 stranger,
-- 10 global admin, 11 parent of p2, 12 club admin, 13 a coach whose role ended, 14 head of another club's academy, 15 another scout
INSERT INTO auth.users SELECT t.id(n) FROM generate_series(1, 15) n;
INSERT INTO profiles SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', CASE WHEN n = 10 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(1, 15) n;
INSERT INTO clubs VALUES (t.id(100), 'Club'), (t.id(101), 'Other');
INSERT INTO teams VALUES (t.id(200), t.id(100), 'A', 'firstName'), (t.id(201), t.id(100), 'B', 'firstName'), (t.id(202), t.id(101), 'C', 'firstName'), (t.id(203), t.id(100), 'Seniors', 'firstName');
INSERT INTO players (id, team_id, name, squad_number, performance_summary) VALUES (t.id(301), t.id(200), 'Jamie Kerr', 8, NULL), (t.id(302), t.id(201), 'Owen Tait', 5, NULL),
  (t.id(303), t.id(202), 'Other Child', 1, NULL), (t.id(304), t.id(203), 'Grown Up', 2, NULL);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(7), t.id(301), 'parent'), (t.id(8), t.id(301), 'self'), (t.id(11), t.id(302), 'parent');
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(3), t.id(200), 'team_coach'), (t.id(3), t.id(203), 'team_coach');
INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(12), t.id(100), 'club_admin');

-- Setting up
SELECT t.gives(9, format('SELECT create_academy(%L, ''X'', ''performance'')::text', t.id(100)), 'error: not_allowed', 'a stranger cannot start an academy');
SELECT t.gives(12, format('SELECT (create_academy(%L, ''Academy'', ''performance'') IS NOT NULL)::text', t.id(100)), 'true', 'a club admin can start their academy');
SELECT t.gives(12, format('SELECT create_academy(%L, ''Again'', ''performance'')::text', t.id(100)), 'error: already_has_academy', 'a club has one academy');
CREATE TABLE t.a AS SELECT id FROM academies; GRANT SELECT ON t.a TO authenticated, anon;
INSERT INTO academies (id, name, club_id) VALUES (t.id(401), 'Other academy', t.id(101));
INSERT INTO user_academies (user_id, academy_id, role, team_ids, ends_on) SELECT t.id(v.u), a.id, v.r, v.teams, v.ends FROM t.a a, (VALUES
  (1, 'head_of_academy', NULL::uuid[], NULL::date), (2, 'academy_coach', ARRAY[t.id(200)], NULL), (4, 'physio', NULL, NULL), (6, 'scout', NULL, NULL), (15, 'scout', NULL, NULL),
  (13, 'academy_coach', NULL, current_date - 1)) v(u, r, teams, ends);
INSERT INTO user_academies (user_id, academy_id, role) VALUES (t.id(14), t.id(401), 'head_of_academy');
SELECT t.rows(1, format('INSERT INTO academy_squads (academy_id, team_id) SELECT a.id, x FROM t.a a, unnest(ARRAY[%L, %L]::uuid[]) x RETURNING 1', t.id(200), t.id(201)), 2, 'the head adds squads') ;
SELECT t.gives(1, format('INSERT INTO academy_squads (academy_id, team_id) SELECT id, %L FROM t.a RETURNING ''in''', t.id(202)), 'error: squad_not_in_club', 'an academy cannot take another club''s team');
SELECT t.gives(2, format('INSERT INTO academy_squads (academy_id, team_id) SELECT id, %L FROM t.a RETURNING ''in''', t.id(203)), 'error: new row violates', 'a coach cannot add squads');
SELECT t.gives(2, format('SELECT add_academy_person((SELECT id FROM t.a), ''p9@x.test'', ''physio'')'), 'error: not_allowed', 'a coach cannot hand out roles');
SELECT t.gives(1, 'UPDATE academies SET growth_enabled = true WHERE id = (SELECT id FROM t.a) RETURNING ''on''', 'error: new row for relation "academies" violates check constraint', 'growth waits for the signed assessment');
SELECT t.gives(1, 'UPDATE academies SET dpia_signed_on = current_date, dpia_signed_by = ''DPO'', concerns_enabled = true WHERE id = (SELECT id FROM t.a) RETURNING ''on''', 'error: no_officer', 'concerns wait for an officer');
SELECT t.gives(1, format('SELECT add_academy_person((SELECT id FROM t.a), ''P5@x.test'', ''academy_welfare_officer'')'), 'added', 'the head names the officer');

-- Players
SELECT t.rows(1, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 2, 'the head sees every squad''s players');
SELECT t.rows(2, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 1, 'a coach sees only their squad');
SELECT t.rows(3, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 1, 'the team''s own coach sees their squad');
SELECT t.rows(4, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 2, 'the physio sees every squad');
SELECT t.rows(6, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 0, 'a scout sees no players');
SELECT t.rows(7, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 0, 'a parent sees no squad list');
SELECT t.rows(13, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 0, 'an ended role sees nothing');
SELECT t.rows(14, 'SELECT * FROM academy_players((SELECT id FROM t.a))', 0, 'another academy''s head sees nothing');
SELECT t.gives(0, 'SELECT count(*)::text FROM academy_players((SELECT id FROM t.a))', 'error: permission denied', 'signed out, nothing answers');
SELECT t.rows(4, 'SELECT * FROM academies', 1, 'the physio can open their own academy');
SELECT t.rows(3, 'SELECT * FROM academies', 1, 'the team''s own coach can open the academy');
SELECT t.rows(9, 'SELECT * FROM academies', 0, 'a stranger sees no academy');

-- Goals and notes
SELECT t.rows(2, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''Half-turn'', ''technical'') RETURNING 1', t.id(301)), 1, 'a coach sets a goal');
SELECT t.rows(4, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''Land well'', ''physical'') RETURNING 1', t.id(301)), 1, 'the physio sets a physical goal');
SELECT t.gives(4, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''Pass'', ''technical'') RETURNING ''in''', t.id(301)), 'error: new row violates', 'the physio sets no technical goal');
SELECT t.gives(2, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''X'', ''technical'') RETURNING ''in''', t.id(302)), 'error: new row violates', 'a coach sets no goal in another squad');
SELECT t.gives(7, format('INSERT INTO academy_goals (player_id, title, corner) VALUES (%L, ''X'', ''technical'') RETURNING ''in''', t.id(301)), 'error: new row violates', 'a parent sets no goal');
SELECT t.gives(2, format('UPDATE academy_goals SET player_id = %L RETURNING ''moved''', t.id(302)), 'error: permission denied', 'a goal cannot be moved to another child');
SELECT t.rows(2, format('INSERT INTO academy_notes (player_id, body, audience) VALUES (%L, ''Shared words'', ''family''), (%L, ''Staff words'', ''staff'') RETURNING 1', t.id(301), t.id(301)), 2, 'a coach writes notes');
SELECT t.gives(2, format('INSERT INTO academy_notes (player_id, body, audience) VALUES (%L, ''X'', ''medical'') RETURNING ''in''', t.id(301)), 'error: new row violates', 'a coach writes no medical note');
SELECT t.gives(2, format('INSERT INTO academy_notes (player_id, body, audience, author_name) VALUES (%L, ''X'', ''staff'', ''Someone else'') RETURNING ''in''', t.id(301)), 'error: permission denied', 'nobody signs a note as someone else');
SELECT t.rows(4, format('INSERT INTO academy_notes (player_id, body, audience) VALUES (%L, ''Knee detail'', ''medical'') RETURNING 1', t.id(301)), 1, 'the physio writes a medical note');
SELECT t.gives(2, format('INSERT INTO academy_notes (player_id, goal_id, body, audience) VALUES (%L, gen_random_uuid(), ''X'', ''staff'') RETURNING ''in''', t.id(301)), 'error: insert or update on table "academy_notes" violates foreign key', 'a note belongs to the player''s own goal');
SELECT t.rows(2, 'SELECT * FROM academy_notes', 2, 'the coach never sees the medical note');
SELECT t.rows(1, 'SELECT * FROM academy_notes', 2, 'nor does the head');
SELECT t.rows(10, 'SELECT * FROM academy_notes', 2, 'nor does a global admin');
SELECT t.rows(4, 'SELECT * FROM academy_notes', 1, 'the physio sees their own and not the coach''s');
SELECT t.rows(5, 'SELECT * FROM academy_notes', 1, 'the officer sees what is shared');
SELECT t.rows(6, 'SELECT * FROM academy_notes', 0, 'a scout sees no notes');
SELECT t.rows(7, 'SELECT * FROM academy_notes', 0, 'a parent reads no note directly');
SELECT t.rows(14, 'SELECT * FROM academy_notes', 0, 'another academy''s head sees no notes');

-- Training changes, reviews and the family's plan
SELECT t.rows(4, format('INSERT INTO academy_training_changes (player_id, what, starts_on, ends_on) VALUES (%L, ''No repeated jumping'', current_date, current_date + 5) RETURNING 1', t.id(301)), 1, 'the physio changes training');
SELECT t.gives(2, 'SELECT training_change FROM academy_players((SELECT id FROM t.a))', 'No repeated jumping', 'the coach sees what to change');
SELECT t.rows(2, format('INSERT INTO academy_reviews (player_id, due_on) VALUES (%L, current_date) RETURNING 1', t.id(301)), 1, 'the coach plans a review');
SELECT t.gives(2, format('INSERT INTO academy_reviews (player_id, due_on) VALUES (%L, current_date) RETURNING ''in''', t.id(301)), 'error: duplicate key', 'one review at a time');
CREATE TABLE t.r AS SELECT id FROM academy_reviews; GRANT SELECT ON t.r TO authenticated;
SELECT t.gives(2, 'UPDATE academy_reviews SET coach_signed_at = now() RETURNING ''signed''', 'error: permission denied', 'nobody signs by writing the row');
SELECT t.gives(2, 'SELECT sign_review_as_coach((SELECT id FROM t.r))::text', 'error: agreed_needed', 'a review needs something agreed');
SELECT t.gives(7, 'SELECT save_review_voice((SELECT id FROM t.r), ''He is tired'')::text', '', 'a parent has their say');
SELECT t.gives(8, 'SELECT save_review_voice((SELECT id FROM t.r), ''I like clips'')::text', '', 'so does the player');
SELECT t.gives(11, 'SELECT save_review_voice((SELECT id FROM t.r), ''X'')::text', 'error: not_allowed', 'another child''s parent does not');
SELECT t.gives(2, 'SELECT string_agg(voice, '','' ORDER BY voice) FROM academy_review_voices', 'parent,player', 'the coach reads both');
SELECT t.gives(7, 'SELECT answer_review_invite((SELECT id FROM t.r), true)::text', '', 'a parent says they are coming');
SELECT t.gives(8, 'SELECT answer_review_invite((SELECT id FROM t.r), false)::text', 'error: not_allowed', 'a player does not answer for them');
SELECT t.gives(2, 'UPDATE academy_reviews SET agreed = ''Light heading'' RETURNING agreed', 'Light heading', 'the coach writes what was agreed');
SELECT t.gives(7, format('SELECT (academy_family_plan(%L)->''reviews'')::text', t.id(301)), '[]', 'the family sees nothing until it is signed');
SELECT t.gives(7, 'SELECT sign_review_as_parent((SELECT id FROM t.r))::text', 'error: not_allowed', 'a parent cannot sign first');
SELECT t.gives(3, 'SELECT sign_review_as_coach((SELECT id FROM t.r), current_date + 90)::text', '', 'the coach signs and sets the next one');
SELECT t.gives(8, 'SELECT sign_review_as_parent((SELECT id FROM t.r))::text', 'error: not_allowed', 'the player cannot sign as the parent');
SELECT t.gives(7, 'SELECT sign_review_as_parent((SELECT id FROM t.r))::text', '', 'the parent signs');
SELECT t.rows(2, 'UPDATE academy_reviews SET agreed = ''Changed'' WHERE id = (SELECT id FROM t.r) RETURNING 1', 0, 'what was signed stands');
SELECT t.gives(7, format('SELECT academy_family_plan(%L)->''reviews''->0->>''agreed''', t.id(301)), 'Light heading', 'the family reads what was agreed');
SELECT t.gives(7, format('SELECT jsonb_array_length(academy_family_plan(%L)->''notes'')::text', t.id(301)), '1', 'and only the notes shared with them');
SELECT t.gives(7, format('SELECT (academy_family_plan(%L)::text ~ ''Staff words|Knee|tired'')::text', t.id(301)), 'false', 'no staff, medical or review words leak into the plan');
SELECT t.gives(7, format('SELECT academy_family_plan(%L)::text', t.id(302)), 'error: not_allowed', 'a parent sees no other child''s plan');
SELECT t.gives(2, format('SELECT academy_family_plan(%L)::text', t.id(301)), 'error: not_allowed', 'the plan is the family''s');

-- Growth
SELECT t.gives(4, format('INSERT INTO academy_growth (player_id, measured_on, height_cm) VALUES (%L, current_date, 160) RETURNING ''in''', t.id(301)), 'error: new row violates', 'nothing is measured while growth is off');
SELECT t.gives(1, 'UPDATE academies SET dpia_signed_on = current_date, dpia_signed_by = ''DPO'', growth_enabled = true, concerns_enabled = true WHERE id = (SELECT id FROM t.a) RETURNING ''on''', 'on', 'the head switches both on once it is signed');
SELECT t.rows(4, format('INSERT INTO academy_growth (player_id, measured_on, height_cm, predicted_adult_cm, joint_pain) VALUES (%L, current_date, 160, 180, true) RETURNING 1', t.id(301)), 1, 'the physio measures');
SELECT t.rows(2, 'SELECT * FROM academy_growth', 0, 'a coach does not read the measurements table');
SELECT t.gives(2, 'SELECT height_cm::text || '' '' || COALESCE(joint_pain::text, ''hidden'') FROM academy_growth_list((SELECT id FROM t.a))', '160.0 hidden', 'a coach sees growth without the health detail');
SELECT t.gives(4, 'SELECT joint_pain::text FROM academy_growth_list((SELECT id FROM t.a))', 'true', 'the physio sees it');
SELECT t.rows(7, 'SELECT * FROM academy_growth_list((SELECT id FROM t.a))', 0, 'a parent sees no squad growth');
SELECT t.gives(4, format('INSERT INTO academy_play_down (player_id, status, approved_on) VALUES (%L, ''approved'', ''2026-10-31'') RETURNING expires_on::text', t.id(301)), '2027-01-31', 'an approval lasts three months');

-- Injuries
SELECT t.rows(4, format('INSERT INTO injury_record (player_id, injury_date, body_part, injury_type) VALUES (%L, current_date, ''Knee'', ''Other'') RETURNING 1', t.id(301)), 1, 'the physio records an injury');
ALTER TABLE injury_record DISABLE ROW LEVEL SECURITY; INSERT INTO injury_record (player_id, injury_date, body_part, injury_type) VALUES (t.id(304), current_date, 'Ankle', 'Other'); ALTER TABLE injury_record ENABLE ROW LEVEL SECURITY;
SELECT t.gives(3, 'SELECT string_agg(body_part, '','') FROM injury_record', 'Ankle', 'a coach sees injuries outside the academy, not in it');
SELECT t.rows(1, 'SELECT * FROM injury_record', 0, 'the head sees no injury detail');
SELECT t.rows(7, 'SELECT * FROM injury_record', 1, 'the parent sees their own child''s');

-- Load
INSERT INTO training_load (player_id, session_date, rpe, duration_minutes, load_au) SELECT t.id(301), current_date - d, 5, 60, 300 FROM unnest(ARRAY[1, 3, 8, 15, 22, 29]) d;
SELECT t.gives(2, 'SELECT this_week::int || ''/'' || usual_week || ''/'' || weeks_logged FROM academy_load((SELECT id FROM t.a))', '600/300/4', 'load sits beside the player''s own usual week');
SELECT t.rows(9, 'SELECT * FROM academy_load((SELECT id FROM t.a))', 0, 'a stranger sees no load');

-- Recruitment
SELECT t.rows(6, 'INSERT INTO academy_prospects (academy_id, name, age_group) SELECT id, ''Callum'', ''U15'' FROM t.a RETURNING 1', 1, 'a scout adds a player');
SELECT t.gives(6, 'INSERT INTO academy_prospects (academy_id, name, age_group, stage, registration_checked_on, parents_agreed_on, medical_received_on, decision_explained_on) SELECT id, ''X'', ''U15'', ''trial'', current_date, current_date, current_date, current_date FROM t.a RETURNING ''in''', 'error: new row violates', 'a scout starts no trial');
SELECT t.rows(6, 'INSERT INTO academy_scout_reports (prospect_id, body, advice) SELECT id, ''Good feet'', ''trial'' FROM academy_prospects RETURNING 1', 1, 'and reports on them');
SELECT t.rows(15, 'SELECT * FROM academy_prospects', 0, 'another scout does not see them');
SELECT t.rows(2, 'SELECT * FROM academy_prospects', 0, 'nor does a coach');
SELECT t.rows(1, 'SELECT * FROM academy_scout_reports', 1, 'the head reads the report');
SELECT t.gives(1, 'UPDATE academy_prospects SET stage = ''trial'' RETURNING ''trial''', 'error: trial_checks_missing', 'no trial with a check missing');
SELECT t.gives(1, 'UPDATE academy_prospects SET stage = ''trial'', registration_checked_on = current_date, parents_agreed_on = current_date, medical_received_on = current_date, decision_explained_on = current_date RETURNING stage', 'trial', 'a trial once every check is done');
SELECT t.rows(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT p.id FROM academy_prospects p, generate_series(1, 5) RETURNING 1', 5, 'five trial matches');
SELECT t.gives(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT id FROM academy_prospects RETURNING ''in''', 'error: trial_limit', 'and no sixth');
SELECT t.gives(1, 'UPDATE academy_prospects SET age_group = ''U11'' RETURNING age_group', 'U11', 'an under 11');
SELECT t.rows(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT id FROM academy_prospects RETURNING 1', 1, 'has no limit');
UPDATE academy_prospects SET delete_after = current_date - 1;
SELECT t.gives(1, 'SELECT delete_expired_prospects()::text', 'error: permission denied', 'nobody runs the clean-up by hand');
DO $$ BEGIN IF delete_expired_prospects() <> 1 THEN RAISE EXCEPTION 'FAILED expired prospects stay'; END IF; END $$;

-- Concerns
SELECT t.gives(7, format('SELECT (report_concern((SELECT id FROM t.a), %L, NULL, ''Worried'') IS NOT NULL)::text', t.id(301)), 'true', 'a parent reports a concern');
SELECT t.gives(2, 'SELECT (report_concern((SELECT id FROM t.a), NULL, ''A visitor'', ''Saw something'') IS NOT NULL)::text', 'true', 'a coach reports a concern');
SELECT t.gives(9, 'SELECT report_concern((SELECT id FROM t.a), NULL, NULL, ''X'')::text', 'error: not_allowed', 'a stranger cannot');
SELECT t.gives(7, format('SELECT report_concern((SELECT id FROM t.a), %L, NULL, ''X'')::text', t.id(303)), 'error: not_allowed', 'not about another club''s child');
CREATE TABLE t.c AS SELECT id FROM academy_concerns WHERE reporter_id = t.id(7); GRANT SELECT ON t.c TO authenticated;
SELECT t.gives(5, 'SELECT count(*)::text FROM academy_concerns', 'error: permission denied', 'nobody reads concerns directly, not even the officer');
SELECT t.gives(10, 'SELECT count(*)::text FROM academy_concerns', 'error: permission denied', 'nor a global admin');
SELECT t.rows(5, 'SELECT * FROM list_concerns((SELECT id FROM t.a))', 2, 'the officer sees there are two');
SELECT t.rows(1, 'SELECT * FROM list_concerns((SELECT id FROM t.a))', 0, 'the head does not');
SELECT t.rows(10, 'SELECT * FROM list_concerns((SELECT id FROM t.a))', 0, 'a global admin does not');
SELECT t.gives(1, 'SELECT body FROM open_concern((SELECT id FROM t.c))', 'error: not_allowed', 'the head cannot open one');
SELECT t.gives(10, 'SELECT body FROM open_concern((SELECT id FROM t.c))', 'error: not_allowed', 'a global admin cannot');
SELECT t.gives(7, 'SELECT body FROM open_concern((SELECT id FROM t.c))', 'error: not_allowed', 'the reporter cannot read it back');
SELECT t.gives(5, 'SELECT mark_concern_recorded((SELECT id FROM t.c), ''C-1'')::text', 'error: not_allowed', 'it is opened before it is closed');
SELECT t.gives(5, 'SELECT player_name || '': '' || body FROM open_concern((SELECT id FROM t.c))', 'Jamie Kerr: Worried', 'the officer opens it');
SELECT t.gives(5, 'SELECT opened_by_name FROM concern_openings((SELECT id FROM t.a))', 'Person 5', 'and the opening is on record');
SELECT t.gives(5, 'SELECT mark_concern_recorded((SELECT id FROM t.c), ''C-1'')::text', '', 'then notes it is in COMET');
SELECT t.gives(7, format('SELECT count(*)::text FROM claim_concern_alert((SELECT id FROM t.c), %L)', t.id(7)), 'error: permission denied', 'only the server asks who to email');
DO $$ BEGIN
  IF (SELECT count(*) FROM claim_concern_alert((SELECT id FROM t.c), t.id(9))) <> 0 THEN RAISE EXCEPTION 'FAILED alert for someone else''s report'; END IF;
  IF (SELECT string_agg(email, ',') FROM claim_concern_alert((SELECT id FROM t.c), t.id(7))) <> 'p5@x.test' THEN RAISE EXCEPTION 'FAILED alert goes to the officer'; END IF;
  IF (SELECT count(*) FROM claim_concern_alert((SELECT id FROM t.c), t.id(7))) <> 0 THEN RAISE EXCEPTION 'FAILED alert sent twice'; END IF;
END $$;
UPDATE user_academies SET ends_on = current_date - 1 WHERE user_id = t.id(5);
SELECT t.gives(7, 'SELECT report_concern((SELECT id FROM t.a), NULL, NULL, ''X'')::text', 'error: no_officer', 'with the officer gone, a report is refused, not lost');

-- Standards, and the first version's leftovers
SELECT t.rows(2, 'SELECT * FROM academy_standards WHERE level = ''performance''', 10, 'the standards are there');
SELECT t.gives(1, 'INSERT INTO academy_standards (framework, level, season, code, title) VALUES (''cas'', ''elite'', ''x'', ''1'', ''X'') RETURNING ''in''', 'error: new row violates', 'an academy does not write the standards');
SELECT t.rows(1, 'INSERT INTO academy_evidence (academy_id, standard_id, summary) SELECT a.id, s.id, ''Done'' FROM t.a a, academy_standards s WHERE s.level = ''performance'' LIMIT 1 RETURNING 1', 1, 'it adds its evidence');
SELECT t.rows(2, 'SELECT * FROM academy_evidence', 0, 'which is the head''s to read');
SELECT t.rows(9, 'SELECT * FROM prospect', 0, 'the first version''s open table is closed');
SELECT t.gives(0, 'SELECT count(*)::text FROM academy_goals', 'error: permission denied', 'signed out, no goals');
SELECT count(*) || ' access checks passed' AS result FROM t.passed;
