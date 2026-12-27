-- Follows numbers.sql in the same database: the live columns the video and numbers rules read. 974 manages team A. 975 is a five-year-old's parent. 976 runs the club and nothing else.
ALTER TABLE teams ADD COLUMN season_end date NOT NULL DEFAULT current_date + 100;
ALTER TABLE events ADD COLUMN IF NOT EXISTS opponent text, ADD COLUMN IF NOT EXISTS event_type text;
INSERT INTO auth.users (id) VALUES (t.id(974)), (t.id(975)), (t.id(976)) ON CONFLICT DO NOTHING;
INSERT INTO profiles (id, name, email, roles) SELECT t.id(n), 'Person ' || n, 'p' || n || '@x.test', ARRAY[]::text[] FROM unnest(ARRAY[971, 972, 973, 974, 975, 976]) n ON CONFLICT DO NOTHING;
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(974), t.id(200), 'team_manager');
INSERT INTO players (id, team_id, name, date_of_birth) VALUES (t.id(9392), t.id(200), 'Wee One', current_date - 1900), (t.id(9393), t.id(200), 'Big One', current_date - 7500);
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(975), t.id(9392), 'parent'), (t.id(972), t.id(9393), 'self');
INSERT INTO user_clubs (user_id, club_id, role) VALUES (t.id(976), t.id(100), 'club_admin');
-- england.sql reopens every role: 13's has ended.
UPDATE user_academies SET ends_on = current_date - 1 WHERE user_id = t.id(13);
