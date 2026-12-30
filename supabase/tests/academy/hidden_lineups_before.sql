-- The line-up tables with the rules the live database had, which let anyone in the team read them.
CREATE TABLE IF NOT EXISTS performance_categories (id uuid PRIMARY KEY, team_id uuid, name text);
CREATE TABLE IF NOT EXISTS event_selections (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, team_id uuid, team_number int, period_number int, formation text, captain_id uuid, performance_category_id uuid, duration_minutes int, player_positions jsonb, substitute_players jsonb);
CREATE TABLE IF NOT EXISTS team_squads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, player_id uuid, event_id uuid, team_number int DEFAULT 1);
CREATE TABLE IF NOT EXISTS team_privacy_settings (team_id uuid PRIMARY KEY, hide_formation_from_parents boolean DEFAULT true, hide_formation_from_players boolean DEFAULT true);
CREATE TABLE IF NOT EXISTS team_staff (id uuid PRIMARY KEY, team_id uuid); CREATE TABLE IF NOT EXISTS user_staff (user_id uuid, staff_id uuid);
CREATE TABLE IF NOT EXISTS player_call_ups (player_id uuid, event_id uuid, status text);
ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time time, ADD COLUMN IF NOT EXISTS end_time time, ADD COLUMN IF NOT EXISTS player_of_match_id uuid;
DO $do$ BEGIN IF to_regprocedure('public.runs_team(uuid)') IS NULL THEN
  CREATE FUNCTION public.runs_team(p_team uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
    SELECT public.is_global_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin')) $$;
END IF; END $do$;
-- As live since call-ups arrived (20270112100000 and after), which this copy doesn't have.
CREATE OR REPLACE FUNCTION public.sees_session(p_event uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.runs_session(p_event) OR EXISTS (SELECT 1 FROM public.events e JOIN public.user_teams ut ON ut.team_id = e.team_id WHERE e.id = p_event AND ut.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.events e JOIN public.players p ON p.team_id = e.team_id JOIN public.user_players up ON up.player_id = p.id WHERE e.id = p_event AND up.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_players up JOIN public.player_call_ups c ON c.player_id = up.player_id WHERE up.user_id = auth.uid() AND c.status = 'agreed' AND c.event_id = p_event) $$;
ALTER TABLE event_selections ENABLE ROW LEVEL SECURITY; ALTER TABLE team_squads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "The team reads it" ON event_selections FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM user_teams WHERE user_id = auth.uid() AND team_id = event_selections.team_id) OR runs_team(team_id));
CREATE POLICY "Users can view squads for their teams" ON team_squads FOR SELECT USING (team_id IN (SELECT team_id FROM user_teams WHERE user_id = auth.uid()));
-- People of their own: 51 coach, 52 parent of 551, 53 the player 552, 54 a parent whose child 553 is called up, 55 a member with no part, 56 a stranger, 57 parent and player, 58 staff by name only.
INSERT INTO auth.users SELECT t.id(n) FROM generate_series(51, 58) n; INSERT INTO profiles SELECT t.id(n), 'Person ' || n, n || '@x.test', ARRAY[]::text[] FROM generate_series(51, 58) n;
INSERT INTO teams (id, club_id, name) SELECT t.id(n), (SELECT club_id FROM teams WHERE id = t.id(200)), 'Team ' || n FROM generate_series(551, 552) n;
INSERT INTO players (id, team_id, name, squad_number) VALUES (t.id(5551), t.id(551), 'One Child', 1), (t.id(5552), t.id(551), 'Two Child', 2), (t.id(5553), t.id(552), 'Three Child', 3);
INSERT INTO user_teams (user_id, team_id, role) VALUES (t.id(51), t.id(551), 'team_coach'), (t.id(52), t.id(551), 'team_parent'), (t.id(55), t.id(551), 'helper'), (t.id(57), t.id(551), 'team_parent'), (t.id(57), t.id(551), 'team_player');
INSERT INTO user_players (user_id, player_id, relationship) VALUES (t.id(52), t.id(5551), 'parent'), (t.id(53), t.id(5552), 'self'), (t.id(54), t.id(5553), 'parent');
INSERT INTO team_staff (id, team_id) VALUES (t.id(559), t.id(551)); INSERT INTO user_staff (user_id, staff_id) VALUES (t.id(58), t.id(559));
INSERT INTO events (id, team_id, opponent, date, event_type) VALUES (t.id(5701), t.id(551), 'Past', current_date - 3, 'fixture'), (t.id(5702), t.id(551), 'Next', current_date + 3, 'friendly'), (t.id(5703), t.id(551), NULL, current_date + 1, 'training');
INSERT INTO player_call_ups (player_id, event_id, status) SELECT t.id(5553), t.id(5702), 'agreed';
INSERT INTO performance_categories (id, team_id, name) VALUES (t.id(5801), t.id(551), 'Reds');
INSERT INTO event_selections (event_id, team_id, team_number, period_number, performance_category_id, captain_id, duration_minutes, player_positions)
  SELECT t.id(e), t.id(551), 1, n, t.id(5801), t.id(5551), 25, jsonb_build_array(jsonb_build_object('playerId', t.id(5551), 'position', CASE n WHEN 1 THEN 'GK' ELSE 'ST' END), jsonb_build_object('playerId', t.id(5552), 'position', 'CM', 'minutes', 20)) FROM unnest(ARRAY[5701, 5702, 5703]) e, generate_series(1, 2) n;
INSERT INTO team_squads (team_id, player_id, event_id) SELECT t.id(551), t.id(p), t.id(e) FROM unnest(ARRAY[5551, 5552]) p, unnest(ARRAY[5701, 5702]) e;
