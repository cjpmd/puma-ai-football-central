-- Follows 20270116090000_head_sees_availability.sql, with an academy of its own.
-- 801 head, 802 administrator, 803 coach, 804 physio, 805 parent, 806 stranger, 807 system administrator, 808 head of another academy, 809 a head whose role ended, 810 wellbeing officer
TRUNCATE t.passed;
INSERT INTO auth.users (id) SELECT t.id(n) FROM generate_series(801, 810) n;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', CASE WHEN n = 807 THEN ARRAY['global_admin'] ELSE ARRAY[]::text[] END FROM generate_series(801, 810) n;
INSERT INTO clubs (id, name) VALUES (t.id(820), 'Ready FC'), (t.id(821), 'Other Ready FC');
INSERT INTO teams (id, club_id, name) VALUES (t.id(830), t.id(820), 'A'), (t.id(831), t.id(821), 'B');
INSERT INTO academies (id, name, club_id, framework) VALUES (t.id(840), 'Ready Academy', t.id(820), 'cas'), (t.id(841), 'Other Ready Academy', t.id(821), 'cas');
INSERT INTO academy_squads (team_id, academy_id) VALUES (t.id(830), t.id(840)), (t.id(831), t.id(841));
INSERT INTO user_academies (user_id, academy_id, role, ends_on) VALUES (t.id(801), t.id(840), 'head_of_academy', NULL), (t.id(802), t.id(840), 'academy_admin', NULL), (t.id(803), t.id(840), 'academy_coach', NULL),
  (t.id(804), t.id(840), 'physio', NULL), (t.id(808), t.id(841), 'head_of_academy', NULL), (t.id(809), t.id(840), 'head_of_academy', current_date - 1), (t.id(810), t.id(840), 'academy_welfare_officer', NULL);
INSERT INTO players (id, team_id, name, squad_number) SELECT t.id(849 + n), t.id(830), 'Player ' || n, n FROM generate_series(1, 6) n;
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(860), t.id(831), 'Player Elsewhere', 1);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(805), t.id(850), 'parent');
-- 850 two injuries, 851 a concussion, 852 no contact, 853 full training, 854 back playing, 855 never injured
INSERT INTO injury_record (player_id, injury_date, body_part, injury_type, rtp_phase, notes, look_again_on, resolved_at) VALUES
  (t.id(850), current_date - 9, 'Knee', 'Ligament sprain', 4, 'secret', current_date + 9, NULL), (t.id(850), current_date - 3, 'Wrist', 'Fracture', 1, 'secret', current_date + 4, NULL),
  (t.id(851), current_date - 5, 'Head', 'Concussion', 1, NULL, current_date - 1, NULL), (t.id(852), current_date - 20, 'Groin', 'Muscle strain', 4, NULL, NULL, NULL),
  (t.id(853), current_date - 30, 'Ankle', 'Ligament sprain', 5, NULL, NULL, NULL), (t.id(854), current_date - 60, 'Shin', 'Other', 5, NULL, current_date + 5, now()),
  (t.id(860), current_date - 2, 'Foot', 'Other', 0, NULL, NULL, NULL);
CREATE FUNCTION t.ready() RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT format('SELECT 1 FROM academy_availability(%L)', t.id(840)) $$;

SELECT t.gives(801, 'SELECT ''x'' FROM (' || t.ready() || ') q', 'error: not_allowed', 'nothing while the switch is off');
SELECT t.gives(801, format('UPDATE academies SET availability_enabled = true WHERE id = %L RETURNING ''on''', t.id(840)), 'error: new row for relation "academies" violates check constraint', 'no switch before the assessment');
UPDATE academies SET dpia_signed_by = 'A Person', dpia_signed_on = current_date WHERE id = t.id(840);
SELECT t.gives(801, 'SELECT ''x'' FROM (' || t.ready() || ') q', 'error: not_allowed', 'signing alone switches nothing on');
SELECT t.gives(803, format('UPDATE academies SET availability_enabled = true WHERE id = %L RETURNING ''on''', t.id(840)), NULL, 'a coach cannot switch it on');
SELECT t.gives(801, format('UPDATE academies SET availability_enabled = true WHERE id = %L RETURNING ''on''', t.id(840)), 'on', 'the head switches it on');

SELECT t.rows(801, t.ready(), 4, 'the head sees one line for each player still coming back');
SELECT t.gives(w, 'SELECT ''x'' FROM (' || t.ready() || ') q', 'error: not_allowed', 'person ' || w || ' is refused') FROM unnest(ARRAY[802, 803, 804, 805, 806, 807, 808, 809, 810]) w;
SELECT t.gives(0, 'SELECT ''x'' FROM (' || t.ready() || ') q', 'error: permission denied', 'so is anyone signed out');
SELECT t.gives(801, format('SELECT stage || '' '' || COALESCE((look_again_on - current_date)::text, ''none'') FROM academy_availability(%L) WHERE player_id = %L', t.id(840), t.id(850 + n)), want, what)
  FROM (VALUES (0, 'not_training 4', 'two injuries: the earliest stage and the next day'), (1, 'not_training none', 'a day gone by is left out, and a concussion reads like the rest'), (2, 'part_training none', 'some training'), (3, 'full_training none', 'full training')) v(n, want, what);
SELECT t.gives(801, format('SELECT string_agg(k, '','' ORDER BY k) FROM (SELECT DISTINCT jsonb_object_keys(to_jsonb(a)) k FROM academy_availability(%L) a) x', t.id(840)), 'look_again_on,player_id,stage', 'and nothing else comes back');
SELECT t.rows(w, 'SELECT 1 FROM injury_record', 0, 'person ' || w || ' still reads no injury') FROM unnest(ARRAY[801, 802, 803, 810]) w;
SELECT t.gives(801, format('UPDATE injury_record SET look_again_on = current_date WHERE player_id = %L RETURNING ''moved''', t.id(850)), NULL, 'nor changes one');
SELECT t.rows(804, format('UPDATE injury_record SET look_again_on = current_date + 2 WHERE player_id = %L RETURNING 1', t.id(852)), 1, 'the physio sets the day');
SELECT t.rows(805, 'SELECT 1 FROM injury_record', 2, 'the family reads their own child''s, as before');
SELECT t.gives(801, format('UPDATE academies SET availability_enabled = false WHERE id = %L RETURNING ''off''', t.id(840)), 'off', 'switched off');
SELECT t.gives(801, 'SELECT ''x'' FROM (' || t.ready() || ') q', 'error: not_allowed', 'and it is gone at once');

SELECT count(*) || ' availability checks passed' FROM t.passed;
