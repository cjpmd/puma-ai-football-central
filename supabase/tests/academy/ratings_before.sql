-- Follows details.sql in the same database: who saw a player's rating history until now.
CREATE TABLE IF NOT EXISTS player_attribute_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), player_id uuid REFERENCES players(id), attribute_name text, value numeric);
ALTER TABLE player_attribute_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage attribute history for their team players" ON player_attribute_history FOR ALL USING (EXISTS (SELECT 1 FROM players p JOIN user_teams ut ON p.team_id = ut.team_id WHERE p.id = player_attribute_history.player_id AND ut.user_id = auth.uid() AND ut.role = ANY (ARRAY['team_manager', 'team_assistant_manager', 'team_coach'])));
CREATE POLICY "Users can view attribute history for their team players" ON player_attribute_history FOR SELECT USING (EXISTS (SELECT 1 FROM players p JOIN user_teams ut ON p.team_id = ut.team_id WHERE p.id = player_attribute_history.player_id AND ut.user_id = auth.uid()));
UPDATE players SET attributes = '[{"name": "Pace", "value": 7}]', performance_summary = '{"status": "injured"}' WHERE id IN (t.id(301), t.id(411));
INSERT INTO player_attribute_history (player_id, attribute_name, value) VALUES (t.id(301), 'Pace', 6), (t.id(411), 'Pace', 5), (t.id(303), 'Pace', 4);
