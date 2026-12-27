-- Follows numbers.sql in the same database. 1 head, 2 coach, 6 scout, 9 stranger, 14 head of another club's academy, 15 another scout.
DELETE FROM t.passed;
DELETE FROM academy_prospects;
CREATE FUNCTION t.add(who int, age text, extra_cols text, extra_vals text) RETURNS text LANGUAGE sql AS $$
  SELECT format('INSERT INTO academy_prospects (academy_id, name, age_group%s) SELECT id, ''Kid %s'', %L%s FROM t.a RETURNING ''in''', extra_cols, who, age, extra_vals) $$;
CREATE FUNCTION t.set(sets text) RETURNS text LANGUAGE sql AS $$ SELECT 'UPDATE academy_prospects SET ' || sets || ' WHERE name = ''Kid 1'' RETURNING ''done''' $$;
CREATE FUNCTION t.scout(who int, target int, card date) RETURNS text LANGUAGE sql AS $$
  SELECT format('SELECT save_academy_scout((SELECT id FROM t.a), %L, ''Tayside'', ''level1'', current_date, current_date, current_date, current_date, NULL, %L, NULL)::text', t.id(target), card) $$;
CREATE FUNCTION t.visit(who int, players text) RETURNS text LANGUAGE sql AS $$
  SELECT format('SELECT (plan_scout_visit((SELECT id FROM t.a), %L, ''academy_match'', now() + interval ''5 days'', ''Host'', '''', '''', ''U13'', %s) IS NOT NULL)::text', t.id(who), players) $$;

-- Scouts
SELECT t.gives(6, t.add(6, 'U13', '', ''), 'error: new row violates', 'a scout with no checks adds nobody');
SELECT t.gives(6, t.scout(6, 6, current_date + 30), 'error: not_allowed', 'a scout does not sign off their own checks');
SELECT t.gives(14, t.scout(14, 6, current_date + 30), 'error: not_allowed', 'nor does another academy''s head');
SELECT t.gives(1, t.scout(1, 2, current_date + 30), 'error: not_a_scout', 'only a scout has a scout''s checks');
SELECT t.gives(1, t.scout(1, 6, current_date - 1), '', 'the head records the checks');
SELECT t.gives(6, t.add(6, 'U13', '', ''), 'error: new row violates', 'an ID card out of date stops them');
SELECT t.gives(1, t.scout(1, 6, current_date + 30), '', 'the card is renewed');
SELECT t.gives(1, t.scout(1, 15, current_date + 30), '', 'and a second scout is checked');
SELECT t.gives(6, t.add(6, 'U13', '', ''), 'in', 'a checked scout adds a player');
SELECT t.rows(1, 'SELECT * FROM academy_scout_list((SELECT id FROM t.a)) WHERE cleared', 2, 'the head sees who may scout');
SELECT t.rows(6, 'SELECT * FROM academy_scout_list((SELECT id FROM t.a))', 1, 'a scout sees their own checks');
SELECT t.rows(9, 'SELECT * FROM academy_scout_list((SELECT id FROM t.a))', 0, 'a stranger sees nobody');
SELECT t.gives(6, 'SELECT count(*)::text FROM academy_scouts', 'error: permission denied', 'the table itself is closed');
SELECT t.gives(6, format('SELECT scout_is_cleared((SELECT id FROM t.a), %L)::text', t.id(15)), 'error: permission denied', 'nobody asks about somebody else');

-- Visits and second opinions
SELECT t.gives(15, t.visit(6, 'NULL'), 'error: not_allowed', 'a scout cannot send another');
SELECT t.gives(9, t.visit(9, 'NULL'), 'error: not_allowed', 'a stranger plans nothing');
SELECT t.gives(1, t.visit(2, 'NULL'), 'error: scout_not_cleared', 'nobody goes without their checks');
SELECT t.rows(15, 'SELECT * FROM academy_prospects', 0, 'the second scout does not see the player');
CREATE TABLE t.kid AS SELECT id FROM academy_prospects; GRANT SELECT ON t.kid TO authenticated;
SELECT t.gives(15, t.visit(15, 'ARRAY[(SELECT id FROM t.kid)]'), 'error: not_allowed', 'not even knowing the id');
SELECT t.gives(1, t.visit(15, 'ARRAY[(SELECT id FROM t.kid)]'), 'true', 'the head sends them');
SELECT t.rows(15, 'SELECT * FROM academy_prospects', 1, 'then they can open the player');
SELECT t.gives(6, 'INSERT INTO academy_scout_reports (prospect_id, body, advice, on_ball) SELECT id, ''Lively'', ''trial'', ''often'' FROM t.kid RETURNING ''in''', 'in', 'the first scout reports');
SELECT t.rows(15, 'SELECT * FROM academy_scout_reports', 0, 'the second cannot read it before forming a view');
SELECT t.gives(15, 'INSERT INTO academy_scout_reports (prospect_id, body, advice, on_ball) SELECT id, ''Quiet'', ''watch_again'', ''rarely'' FROM t.kid RETURNING ''in''', 'in', 'and reports too');
SELECT t.rows(1, 'SELECT * FROM academy_scout_reports', 2, 'the head compares both');
SELECT t.rows(6, 'SELECT * FROM academy_scout_visits', 0, 'a scout sees only their own visits');
SELECT t.gives(15, 'UPDATE academy_scout_visits SET host_told_at = now() RETURNING ''done''', NULL, 'the club, not the scout, says the host was told');
SELECT t.gives(1, 'UPDATE academy_scout_visits SET host_told_at = now() RETURNING ''done''', 'done', 'which the head does');
SELECT t.gives(6, 'SELECT finish_scout_visit((SELECT id FROM academy_scout_visits LIMIT 1), ''x'')::text', 'error: not_allowed', 'no writing up somebody else''s visit');
SELECT t.gives(15, 'SELECT finish_scout_visit((SELECT id FROM academy_scout_visits LIMIT 1), ''Went well'')::text', '', 'they write up their own');
SELECT t.rows(2, 'SELECT * FROM academy_scout_visits', 0, 'a coach sees no visits');

-- Reaching a family, and trials
SELECT t.gives(1, t.add(1, 'U13', '', ''), 'in', 'the head follows a player');
SELECT t.gives(1, t.set('parents_agreed_on = current_date'), 'error: registered_with_needed', 'first, where are they registered?');
SELECT t.gives(1, t.set('registered_with = ''academy'', parents_agreed_on = current_date'), 'error: registered_elsewhere', 'another academy''s player is left alone');
SELECT t.gives(1, t.set('registered_with = ''grassroots'', parents_agreed_on = current_date'), 'error: club_agreement_first', 'the club comes before the parents');
SELECT t.gives(1, t.set('registered_with = ''grassroots'', club_agreed_on = current_date, parents_agreed_on = current_date'), 'error: club_agreement_first', 'and somebody there has a name');
SELECT t.gives(1, t.set('registered_with = ''grassroots'', club_agreed_on = current_date, club_agreed_by = ''Jo'', parents_agreed_on = current_date'), 'done', 'then the parents');
SELECT t.gives(1, t.set('stage = ''trial'''), 'error: trial_checks_missing', 'the other checks still hold');
SELECT t.gives(1, t.set('registration_checked_on = current_date, medical_received_on = current_date, decision_explained_on = current_date, stage = ''trial'''), 'error: trial_plan_missing', 'a trial has an end and a named person');
SELECT t.gives(1, t.set('registration_checked_on = current_date, medical_received_on = current_date, decision_explained_on = current_date'), 'done', 'the checks are ticked');
SELECT t.gives(1, t.set('stage = ''trial'', trial_ends_on = current_date + 42, trial_contact = ''Sam'''), 'done', 'the trial starts');
SELECT t.gives(1, t.set('registered_with = ''academy'''), 'error: registered_elsewhere', 'and stops being allowed if they sign elsewhere');
SELECT t.rows(1, 'INSERT INTO academy_trial_matches (prospect_id, kind) SELECT id, ''training'' FROM academy_prospects p, generate_series(1, 7) WHERE name = ''Kid 1'' RETURNING 1', 7, 'training has no limit');
SELECT t.rows(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT id FROM academy_prospects p, generate_series(1, 5) WHERE name = ''Kid 1'' RETURNING 1', 5, 'five matches');
SELECT t.gives(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT id FROM academy_prospects WHERE name = ''Kid 1'' RETURNING ''in''', 'error: trial_limit', 'and no sixth');
SELECT t.gives(1, t.set('stage = ''not_now'''), 'error: feedback_first', 'no trial ends in silence');
SELECT t.gives(1, t.set('stage = ''watching'''), 'error: feedback_first', 'nor by moving them back a step');
SELECT t.gives(1, t.set('stage = ''not_now'', feedback = ''Loved your passing'', feedback_given_on = current_date'), 'done', 'the family hears first');
SELECT t.gives(1, t.set('look_again_on = current_date + 200'), 'done', 'and they are looked at again');
SELECT t.gives(1, t.set('look_again_on = current_date + 500'), 'error: new row for relation', 'never after the record has gone');
SELECT t.gives(1, t.set('delete_after = current_date + 600'), 'error: tell_family_first', 'no longer than a year in secret');
SELECT t.gives(1, t.set('family_told_on = current_date, delete_after = current_date + 600'), 'done', 'longer once the family knows');
SELECT t.gives(1, t.set('stage = ''trial''') , 'done', 'a second trial');
SELECT t.gives(1, 'SELECT (feedback IS NULL)::text FROM academy_prospects WHERE name = ''Kid 1''', 'true', 'needs its own feedback');
SELECT t.gives(1, t.set('stage = ''signed'''), 'done', 'signing is its own answer');

-- Early years
SELECT t.gives(1, t.add(1, 'U8', ', registered_with, parents_agreed_on', ', ''none'', current_date'), 'error: early_years_off', 'the early years start switched off');
SELECT t.gives(1, 'UPDATE academies SET early_years_enabled = true WHERE id = (SELECT id FROM t.a) RETURNING ''on''', 'on', 'the head switches them on');
UPDATE academies SET dpia_signed_on = NULL, dpia_signed_by = NULL WHERE id = t.id(401);
SELECT t.gives(14, format('UPDATE academies SET early_years_enabled = true WHERE id = %L RETURNING ''on''', t.id(401)), 'error: new row for relation "academies"', 'not without a signed assessment');
SELECT t.gives(1, t.add(1, 'U8', '', ''), 'error: early_parent_first', 'no under 8''s name without a parent');
SELECT t.gives(1, t.add(1, 'U8', ', registered_with, parents_agreed_on', ', ''grassroots'', current_date'), 'error: club_agreement_first', 'nor around their club');
DELETE FROM academy_prospects WHERE name = 'Kid 1';
SELECT t.gives(1, t.add(1, 'U8', ', registered_with, parents_agreed_on', ', ''none'', current_date'), 'in', 'with a parent, yes');
SELECT t.gives(1, t.set('stage = ''signed'''), 'error: early_no_trial', 'nobody signs at seven');
SELECT t.gives(1, t.set('parents_agreed_on = NULL'), 'error: early_parent_first', 'and the parent''s word stays on record');
SELECT t.gives(1, 'INSERT INTO academy_scout_reports (prospect_id, body, advice) SELECT id, ''Loves it'', ''trial'' FROM academy_prospects WHERE name = ''Kid 1'' RETURNING ''in''', 'error: early_no_judging', 'no trial advice');
SELECT t.gives(1, 'INSERT INTO academy_scout_reports (prospect_id, body, advice, on_ball) SELECT id, ''Loves it'', ''watch_again'', ''often'' FROM academy_prospects WHERE name = ''Kid 1'' RETURNING ''in''', 'error: early_no_judging', 'no marks');
SELECT t.gives(1, 'INSERT INTO academy_scout_reports (prospect_id, body, advice) SELECT id, ''Loves it'', ''watch_again'' FROM academy_prospects WHERE name = ''Kid 1'' RETURNING ''in''', 'in', 'words are fine');

-- Needs and open sessions
SELECT t.gives(1, 'INSERT INTO academy_needs (academy_id, age_group, position) SELECT id, ''U14'', ''Left back'' FROM t.a RETURNING ''in''', 'in', 'the head says what is needed');
SELECT t.gives(6, 'INSERT INTO academy_needs (academy_id, age_group, position) SELECT id, ''U14'', ''Winger'' FROM t.a RETURNING ''in''', 'error: new row violates', 'a scout does not');
SELECT t.rows(6, 'SELECT * FROM academy_needs', 1, 'but reads it');
SELECT t.rows(2, 'SELECT * FROM academy_needs', 0, 'a coach has no part in it');
SELECT t.gives(1, 'INSERT INTO academy_open_sessions (academy_id, kind, on_date, place, youngest, oldest, came, born_late) SELECT id, ''open'', current_date, ''Park'', 5, 8, 10, 11 FROM t.a RETURNING ''in''', 'error: new row for relation', 'the counts have to add up');
SELECT t.gives(1, 'INSERT INTO academy_open_sessions (academy_id, kind, on_date, place, youngest, oldest) SELECT id, ''open'', current_date, ''Park'', 5, 8 FROM t.a RETURNING ''in''', 'in', 'an open session');
SELECT t.gives(14, 'SELECT (count(*))::text FROM academy_open_sessions', '0', 'another academy sees none of it');
SELECT t.gives(0, 'SELECT count(*)::text FROM academy_needs', 'error: permission denied', 'nor anyone signed out');

-- Rulebooks. The academy moves to England, then Wales, with nobody left on its books.
SELECT t.gives(1, 'UPDATE academies SET framework = ''eppp'' WHERE id = (SELECT id FROM t.a) RETURNING ''moved''', 'error: rulebook_in_use', 'rules do not change under players already followed');
DELETE FROM academy_prospects;
SELECT t.gives(1, 'UPDATE academies SET framework = ''eppp'' WHERE id = (SELECT id FROM t.a) RETURNING framework || COALESCE(level, '' no level'')', 'eppp no level', 'England has no Scottish level');
SELECT t.gives(1, 'UPDATE academies SET framework = ''other'' WHERE id = (SELECT id FROM t.a) RETURNING ''moved''', 'error: insert or update on table', 'a rulebook has to exist');
SELECT t.gives(1, 'UPDATE academy_rulebooks SET trial_weeks = 52 RETURNING ''changed''', 'error: permission denied', 'nobody edits the rules from the app');
SELECT t.rows(1, 'SELECT * FROM academy_scout_list((SELECT id FROM t.a)) WHERE cleared', 0, 'Scottish checks do not clear a scout in England');
SELECT t.gives(1, format('SELECT save_academy_scout((SELECT id FROM t.a), %L, NULL, ''working'', current_date, current_date, current_date, current_date, current_date, current_date + 30, NULL)::text', t.id(6)), '', 'a course under way is recorded');
SELECT t.gives(6, 'SELECT cleared_to_scout((SELECT id FROM t.a))::text', 'false', 'and is not enough in England');
SELECT t.gives(1, format('SELECT save_academy_scout((SELECT id FROM t.a), %L, NULL, ''held'', current_date, current_date, current_date, current_date, NULL, current_date + 30, NULL)::text', t.id(6)), '', 'the qualification is held');
SELECT t.gives(6, 'SELECT cleared_to_scout((SELECT id FROM t.a))::text', 'false', 'the league has to register them too');
SELECT t.gives(1, format('SELECT save_academy_scout((SELECT id FROM t.a), %L, NULL, ''held'', current_date, current_date, current_date, current_date, current_date, current_date + 30, NULL)::text', t.id(6)), '', 'the league does');
SELECT t.gives(6, 'SELECT cleared_to_scout((SELECT id FROM t.a))::text', 'true', 'now they may');
SELECT t.gives(1, t.add(1, 'U8', '', ''), 'error: early_parent_first', 'under 8 is early in England too');
SELECT t.gives(1, t.add(1, 'U9', '', ''), 'in', 'under 9 is not');
SELECT t.gives(1, t.set('registered_with = ''academy'', parents_agreed_on = current_date'), 'error: academy_consent_first', 'another academy has to consent in writing');
SELECT t.gives(1, t.set('registered_with = ''academy'', club_agreed_on = current_date, club_agreed_by = ''Jo'', parents_agreed_on = current_date'), 'done', 'and can');
SELECT t.gives(1, t.set('registered_with = ''grassroots'', club_agreed_on = NULL, club_agreed_by = NULL'), 'done', 'a grassroots club gives no permission in England');
SELECT t.gives(1, t.set('registration_checked_on = current_date, medical_received_on = current_date, decision_explained_on = current_date, trial_contact = ''Sam'', trial_ends_on = current_date + 55'), 'done', 'the shared checks are done');
SELECT t.gives(1, t.set('club_asked_on = current_date - 6, stage = ''trial'''), 'error: club_notice_first', 'six days is not seven');
SELECT t.gives(1, t.set('club_asked_on = current_date - 7, stage = ''trial'''), 'error: school_notice_first', 'the school is told as well');
SELECT t.gives(1, t.set('club_asked_on = current_date - 7, school_told_on = current_date - 7, stage = ''trial'''), 'error: travel_first', 'the journey is checked at under 9');
SELECT t.gives(1, t.set('club_asked_on = current_date - 7, school_told_on = current_date - 7, travel_checked_on = current_date, stage = ''trial'''), 'error: league_first', 'the league confirms');
SELECT t.gives(1, t.set('club_asked_on = current_date - 7, school_told_on = current_date - 7, travel_checked_on = current_date, league_confirmed_on = current_date, trial_ends_on = current_date + 56, stage = ''trial'''), 'error: trial_too_long', 'eight weeks and a day is too long');
SELECT t.gives(1, t.set('club_asked_on = current_date - 7, school_told_on = current_date - 7, travel_checked_on = current_date, league_confirmed_on = current_date, stage = ''trial'''), 'done', 'eight weeks is not');
SELECT t.gives(1, t.set('trial_ends_on = current_date + 83'), 'error: trial_too_long', 'nor longer without the league');
SELECT t.gives(1, t.set('trial_ends_on = current_date + 83, trial_extended_on = current_date'), 'done', 'four more weeks with it');
SELECT t.gives(1, t.set('trial_ends_on = current_date + 84'), 'error: trial_too_long', 'and no more');
SELECT t.gives(1, t.set('trial_started_on = current_date + 30'), 'done', 'moving the start');
SELECT t.gives(1, 'SELECT (trial_started_on = current_date)::text FROM academy_prospects', 'true', 'changes nothing');
SELECT t.rows(1, 'INSERT INTO academy_trial_matches (prospect_id) SELECT id FROM academy_prospects, generate_series(1, 8) RETURNING 1', 8, 'matches are not counted in England');
SELECT t.gives(1, t.set('stage = ''not_now'', feedback = ''Well done'', feedback_given_on = current_date'), 'done', 'feedback matters everywhere');
SELECT t.gives(1, t.set('stage = ''trial'', trial_ends_on = current_date + 10'), 'error: trial_this_season', 'one trial a season');
UPDATE academy_prospects SET trial_started_on = trial_started_on; ALTER TABLE academy_prospects DISABLE TRIGGER academy_trial_ready; UPDATE academy_prospects SET trial_started_on = current_date - 400; ALTER TABLE academy_prospects ENABLE TRIGGER academy_trial_ready;
SELECT t.gives(1, t.set('stage = ''trial'', trial_ends_on = current_date + 10'), 'done', 'another the next season');
DELETE FROM academy_prospects;
SELECT t.gives(1, 'UPDATE academies SET framework = ''faw'' WHERE id = (SELECT id FROM t.a) RETURNING ''moved''', 'moved', 'the academy moves to Wales');
SELECT t.gives(1, t.add(1, 'U13', '', ''), 'error: rules_not_ready', 'where recruitment is shut');
SELECT t.gives(1, t.visit(1, 'NULL'), 'error: rules_not_ready', 'visits too');
SELECT t.gives(12, format('SELECT create_academy(%L, ''Again'', NULL)::text', t.id(100)), 'error: rulebook_needed', 'a new academy chooses its rules');
SELECT t.gives(9, 'SELECT academy_rulebook((SELECT id FROM t.a))::text', 'error: permission denied', 'the lookup is for the rules alone');
SELECT count(*) || ' scouting checks passed' FROM t.passed;
