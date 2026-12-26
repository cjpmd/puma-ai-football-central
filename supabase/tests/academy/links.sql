-- Follows links_before.sql and the migration. 3 coach of A, 7 parent of p1 and in team A, 8 p1 himself (14), 9 stranger, 10 global admin, 11 parent of p2,
-- 12 club admin, 31 coach of the other club's team C, 32 second parent of p1.
TRUNCATE t.passed;
INSERT INTO auth.users (id, email) VALUES (t.id(41), 'p41@x.test'), (t.id(42), 'p42@x.test'), (t.id(43), 'p43@x.test');
INSERT INTO profiles SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', ARRAY[]::text[] FROM unnest(ARRAY[41, 42, 43]) n;

-- A stranger gets nowhere by themselves
SELECT t.rows(9, 'SELECT * FROM players', 0, 'a stranger sees no player');
SELECT t.gives(p, format('INSERT INTO user_teams (user_id, team_id, role) VALUES (auth.uid(), %L, ''team_player'') RETURNING role', t.id(200)), 'error: new row violates', 'person ' || p || ' cannot add themselves to a team') FROM unnest(ARRAY[9, 11, 31]) p;
SELECT t.gives(p, format('INSERT INTO user_clubs (user_id, club_id, role) VALUES (auth.uid(), %L, ''club_member'') RETURNING role', t.id(100)), 'error: new row violates', 'person ' || p || ' cannot add themselves to a club') FROM unnest(ARRAY[9, 31]) p;
SELECT t.gives(p, format('INSERT INTO user_players (user_id, player_id, relationship) VALUES (auth.uid(), %L, ''parent'') RETURNING relationship', t.id(301)), 'error: new row violates', 'person ' || p || ' cannot name themselves a parent') FROM unnest(ARRAY[2, 3, 9, 11, 31]) p;
SELECT t.gives(7, format('INSERT INTO user_players (user_id, player_id, relationship) VALUES (auth.uid(), %L, ''parent'') RETURNING relationship', t.id(303)), 'error: new row violates', 'a parent cannot name themselves another child''s parent');
SELECT t.rows(7, format('UPDATE user_players SET player_id = %L WHERE player_id = %L RETURNING 1', t.id(303), t.id(301)), 0, 'nor point their link at another child');
SELECT t.gives(p, format('INSERT INTO user_staff (user_id, staff_id) VALUES (auth.uid(), %L) RETURNING ''in''', t.id(801)), 'error: new row violates', 'person ' || p || ' cannot name themselves staff') FROM unnest(ARRAY[7, 9]) p;
SELECT t.rows(p, 'SELECT * FROM club_join_codes', 0, 'person ' || p || ' cannot list club codes') FROM unnest(ARRAY[0, 9]) p;
SELECT t.rows(9, 'SELECT * FROM player_codes', 0, 'a stranger sees no code');
SELECT t.rows(9, 'SELECT * FROM player_medical', 0, 'a stranger sees no medical note');

-- What a squad's families see of each other
SELECT t.rows(7, format('SELECT 1 FROM players WHERE id = %L', t.id(411)), 1, 'a parent still sees the squad');
SELECT t.rows(p, 'SELECT 1 FROM players WHERE COALESCE(medical_conditions, medical_treatment, linking_code, parent_linking_code) IS NOT NULL', 0, 'person ' || p || ' finds no note or code in the record') FROM unnest(ARRAY[3, 7, 10]) p;
SELECT t.gives(p, 'SELECT string_agg(conditions || COALESCE(treatment, ''-''), '','') FROM player_medical', want, 'person ' || p || ' and the medical notes') FROM (VALUES (3, 'Asthma-'), (7, 'Asthma-'), (8, 'Asthma-'), (10, 'Asthma-'), (12, 'Asthma-'), (11, NULL), (31, NULL)) v(p, want);
SELECT t.rows(p, format('SELECT 1 FROM player_codes WHERE player_id = %L', t.id(301)), n, 'person ' || p || ' sees ' || n || ' code') FROM (VALUES (3, 1), (10, 1), (12, 1), (7, 0), (8, 0), (11, 0), (31, 0)) v(p, n);
SELECT t.gives(3, format('UPDATE player_codes SET linking_code = ''mine'' WHERE player_id = %L RETURNING linking_code', t.id(301)), 'error: permission denied', 'codes are changed only through the record');
SELECT t.gives(0, 'SELECT count(*)::text FROM ' || x, 'error: permission denied', 'signed out, no ' || x) FROM unnest(ARRAY['player_codes', 'player_medical', 'verify_parent_linking_code(''AB123456'')', 'verify_player_linking_code(''abc123def456'')']) x;

-- What a family changes
SELECT t.gives(7, format('UPDATE players SET fun_stats = ''{"pace": 9}'', card_design_id = ''gold'', photo_url = ''p'', play_style = ''x'', kit_sizes = ''{"top": "M"}'' WHERE id = %L RETURNING card_design_id', t.id(301)), 'gold', 'a parent changes the card, photo and kit');
SELECT t.gives(7, format('UPDATE players SET %s WHERE id = %L RETURNING ''done''', x, t.id(301)), 'error: Only the team', 'a parent cannot change ' || x) FROM unnest(ARRAY['name = ''Changed''', 'date_of_birth = ''2001-01-01''', format('team_id = %L', t.id(201)), 'squad_number = 99', 'status = ''left''', 'availability = ''red''', 'parent_linking_code = ''AA000000''', 'linking_code = ''x''', 'medical_conditions = ''None''']) x;
SELECT t.gives(7, format('UPDATE players SET name = name, availability = availability, fun_stats = NULL WHERE id = %L RETURNING name', t.id(301)), 'Jamie Kerr', 'sending the same details back is not a change');
SELECT t.gives(7, format('UPDATE player_medical SET treatment = ''Inhaler'' WHERE player_id = %L RETURNING treatment', t.id(301)), 'Inhaler', 'a parent keeps the medical notes right');
SELECT t.rows(8, format('UPDATE player_medical SET treatment = ''None'' WHERE player_id = %L RETURNING 1', t.id(301)), 0, 'a player under 18 reads them only');
SELECT t.gives(p, format('INSERT INTO player_medical (player_id, conditions) VALUES (%L, ''x'') RETURNING conditions', t.id(302)), 'error: new row violates', 'person ' || p || ' cannot write another child''s') FROM unnest(ARRAY[3, 7, 9, 31]) p;
SELECT t.gives(3, format('UPDATE players SET name = ''Jamie K'', availability = ''amber'', medical_conditions = ''Nut allergy'' WHERE id = %L RETURNING concat_ws(''/'', name, availability, medical_conditions)', t.id(301)), 'Jamie K/amber', 'the staff change anything');
SELECT t.gives(3, format('SELECT conditions || ''/'' || treatment FROM player_medical WHERE player_id = %L', t.id(301)), 'Nut allergy/Inhaler', 'and a note sent the old way lands in its new place');

-- Codes
SELECT t.gives(3, format('UPDATE players SET parent_linking_code = ''CD222222'', parent_linking_code_expires_at = now() + interval ''1 day'' WHERE id = %L RETURNING COALESCE(parent_linking_code, ''moved'')', t.id(301)), 'moved', 'the staff renew a parent code');
SELECT t.gives(3, format('SELECT concat_ws(''/'', linking_code, parent_linking_code, parent_linking_code_expires_at > now()) FROM player_codes WHERE player_id = %L', t.id(301)), 'abc123def456/CD222222/t', 'and only that code changes');
SELECT t.gives(41, 'SELECT player_name FROM join_team_with_code(''parent'', ''AB123456'')', 'error: code_unknown', 'the old code stops working');
SELECT t.gives(41, 'SELECT player_name FROM join_team_with_code(''parent'', ''ZZ999999'')', 'error: code_expired', 'as does one past its date');
SELECT t.gives(41, 'SELECT player_name || is_expired FROM verify_parent_linking_code('' cd222222 '')', 'Jamie Kfalse', 'a code shows whose it is');
SELECT t.gives(41, 'SELECT player_name || pending FROM join_team_with_code(''parent'', ''cd 222222'')', 'Jamie Kfalse', 'a parent joins with it');
SELECT t.gives(41, 'SELECT string_agg(relationship || creation_method, '','') FROM user_players', 'parentsignup_code', 'and is linked to that child alone');
SELECT t.gives(41, 'SELECT string_agg(role, '','') FROM user_teams', 'team_parent', 'and to the team');
SELECT t.gives(42, 'SELECT player_name FROM verify_player_linking_code(''ABC123DEF456'')', 'Jamie K', 'a player''s code is found in capitals');
SELECT t.gives(42, 'SELECT player_name FROM join_team_with_code(''player'', ''ABC123DEF456'')', 'Jamie K', 'and joins them');
SELECT t.gives(43, 'SELECT pending::text FROM join_team_with_code(''staff'', ''TEAMA1'')', 'true', 'staff wait for approval');
SELECT t.rows(43, 'SELECT * FROM players', 0, 'and see nobody until then');
SELECT t.gives(3, format('INSERT INTO players (team_id, name, squad_number, medical_conditions, parent_linking_code) VALUES (%L, ''New One'', 77, ''Hay fever'', generate_parent_linking_code()) RETURNING COALESCE(linking_code, parent_linking_code, medical_conditions, ''moved'')', t.id(200)), 'moved', 'a new player is added');
SELECT t.gives(3, 'SELECT (length(c.linking_code) > 8)::text || length(c.parent_linking_code) || m.conditions FROM players p JOIN player_codes c ON c.player_id = p.id JOIN player_medical m ON m.player_id = p.id WHERE p.name = ''New One''', 'true8Hay fever', 'with both codes and their notes');
SELECT t.gives(p, format('INSERT INTO players (team_id, name, squad_number) VALUES (%L, ''Nope'', 78) RETURNING name', t.id(200)), 'error: new row violates', 'person ' || p || ' cannot add one') FROM unnest(ARRAY[7, 9]) p;

-- Leaving
SELECT t.rows(41, 'DELETE FROM user_players RETURNING 1', 1, 'a parent can still unlink themselves');

-- Invitations
SELECT t.gives(p, format('INSERT INTO user_invitations (email, role, team_id, player_id, invited_by) VALUES (''p9@x.test'', ''parent'', %L, %L, auth.uid()) RETURNING role', t.id(200), t.id(301)), want, 'person ' || p || ' inviting to team A') FROM (VALUES (3, 'parent'), (12, 'parent'), (10, 'parent'), (7, 'error: new row violates'), (9, 'error: new row violates'), (31, 'error: new row violates')) v(p, want);
SELECT t.gives(3, format('INSERT INTO user_invitations (email, role, player_id, invited_by) VALUES (''p9@x.test'', ''parent'', %L, auth.uid()) RETURNING role', t.id(303)), 'error: new row violates', 'nor for another team''s player');
SELECT t.gives(3, format('INSERT INTO user_invitations (email, role, team_id, invited_by) VALUES (''p9@x.test'', ''parent'', %L, %L) RETURNING role', t.id(200), t.id(10)), 'error: new row violates', 'nor in someone else''s name');
SELECT t.rows(9, 'UPDATE user_invitations SET role = ''staff'' RETURNING 1', 0, 'a stranger changes none');
SELECT t.rows(3, 'UPDATE user_invitations SET status = ''expired'' RETURNING 1', 1, 'whoever sent one can');

-- Drill files
INSERT INTO drills (id, name, is_public, created_by) VALUES (t.id(901), 'Rondo', false, t.id(3)), (t.id(902), 'Open', true, t.id(3)), (t.id(903), t.id(903) || '/x', true, t.id(9));
INSERT INTO drill_media (drill_id, file_url) VALUES (t.id(902), 'https://x/drill-media/drills/' || t.id(3) || '/1-my%20clip.mp4');
SELECT t.gives(3, format('INSERT INTO storage.objects (bucket_id, name) VALUES (''drill-media'', ''drills/%s/%s'') RETURNING ''in''', t.id(3), f), 'in', 'a coach adds ' || f) FROM unnest(ARRAY['1-my clip.mp4', '2-private.mp4']) f;
SELECT t.gives(9, format('INSERT INTO storage.objects (bucket_id, name) VALUES (''drill-media'', ''drills/%s/3.mp4'') RETURNING ''in''', t.id(3)), 'error: new row violates', 'nobody adds to someone else''s folder');
SELECT t.rows(p, 'SELECT * FROM storage.objects', n, 'person ' || p || ' sees ' || n || ' drill files') FROM (VALUES (3, 2), (9, 1), (0, 0)) v(p, n);
SELECT t.rows(9, 'DELETE FROM storage.objects RETURNING 1', 0, 'nor removes one');
SELECT t.rows(3, 'DELETE FROM storage.objects RETURNING 1', 2, 'whoever added them can');
SELECT count(*) || ' player access checks passed' FROM t.passed;
