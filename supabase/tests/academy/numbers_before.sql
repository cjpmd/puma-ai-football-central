-- Follows ratings.sql in the same database: who read match minutes and season totals until now.
-- 3 coach of A, 7 parent of p1 and in team A, 8 p1 himself, 9 stranger, 31 coach of team C. 971 becomes a helper of team A, 972 its older-style coach, 973 linked to p1 with no team.
ALTER TABLE event_player_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view player stats for their teams" ON event_player_stats FOR SELECT USING (EXISTS (SELECT 1 FROM events e JOIN user_teams ut ON ut.team_id = e.team_id WHERE e.id = event_player_stats.event_id AND ut.user_id = auth.uid()));
CREATE POLICY "Team staff can manage player stats" ON event_player_stats FOR ALL USING (EXISTS (SELECT 1 FROM events e JOIN user_teams ut ON ut.team_id = e.team_id WHERE e.id = event_player_stats.event_id AND ut.user_id = auth.uid() AND ut.role = ANY (ARRAY['team_manager', 'team_assistant_manager', 'team_coach'])));
GRANT SELECT (match_stats) ON players TO authenticated;
INSERT INTO auth.users (id) VALUES (t.id(971)), (t.id(972)), (t.id(973)) ON CONFLICT DO NOTHING;
INSERT INTO user_teams (user_id, team_id, role) SELECT t.id(v.u), p.team_id, v.r FROM players p, (VALUES (971, 'team_helper'), (972, 'coach')) v(u, r) WHERE p.id = t.id(301);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(973), t.id(301), 'parent');
INSERT INTO players (id, team_id, name) SELECT t.id(9390), team_id, 'Team mate' FROM players WHERE id = t.id(301);
UPDATE players SET match_stats = '{"totalMinutes": 90}' WHERE id IN (t.id(301), t.id(9390));
DELETE FROM event_player_stats;
INSERT INTO events (id, team_id, title, date) SELECT t.id(9391), team_id, 'Match', current_date FROM players WHERE id = t.id(301);
INSERT INTO event_player_stats (event_id, player_id, minutes_played, position) VALUES (t.id(9391), t.id(301), 40, 'GK'), (t.id(9391), t.id(9390), 50, 'ST');
DELETE FROM fitness_test_result; DELETE FROM training_load;
INSERT INTO fitness_test_result (player_id, test_date, test_name, value) VALUES (t.id(301), current_date, '10 m', 2);
INSERT INTO training_load (player_id, session_date, rpe, duration_minutes, load_au) VALUES (t.id(301), current_date, 5, 60, 300);
