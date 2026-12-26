-- The live rules on players and on who is linked to what, as they stood on 26 December 2026, before 20261229090000_close_player_access.sql.
-- Follows teams.sql in the same database.
ALTER TABLE players ADD COLUMN medical_treatment text, ADD COLUMN linking_code text UNIQUE DEFAULT encode(uuid_send(gen_random_uuid()), 'hex'), ADD COLUMN parent_linking_code_expires_at timestamptz,
  ADD COLUMN card_design_id text, ADD COLUMN fun_stats jsonb, ADD COLUMN play_style text, ADD COLUMN kit_sizes jsonb, ADD COLUMN updated_at timestamptz DEFAULT now();
ALTER TABLE players ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE user_players ADD COLUMN created_by uuid, ADD COLUMN creation_method text, ADD UNIQUE (user_id, player_id);
ALTER TABLE user_teams ADD UNIQUE (user_id, team_id, role);
ALTER TABLE teams ADD COLUMN IF NOT EXISTS team_join_code text, ADD COLUMN IF NOT EXISTS team_join_code_expires_at timestamptz;
ALTER TABLE auth.users ADD COLUMN email text, ADD COLUMN email_confirmed_at timestamptz, ADD COLUMN confirmation_sent_at timestamptz;
CREATE TABLE IF NOT EXISTS team_staff (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, user_id uuid, name text, email text, role text, updated_at timestamptz);
CREATE TABLE user_staff (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, staff_id uuid REFERENCES team_staff(id), relationship text, UNIQUE (user_id, staff_id));
CREATE TABLE staff_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, user_id uuid, name text, email text, status text, requested_at timestamptz, reviewed_at timestamptz, reviewed_by uuid, updated_at timestamptz);
CREATE TABLE team_code_usage (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, code_used text, user_id uuid, role_joined text);
CREATE TABLE club_join_codes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid, code text, is_active boolean DEFAULT true, expires_at timestamptz DEFAULT now() + interval '1 day');
CREATE TABLE user_invitations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text, name text, role text, team_id uuid, player_id uuid, staff_id uuid, invitation_code text, status text DEFAULT 'pending', invited_by uuid, accepted_by uuid);
CREATE TABLE drills (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, is_public boolean, created_by uuid, team_id uuid);
CREATE TABLE drill_media (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), drill_id uuid, file_url text);
CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO anon, authenticated;
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1] $$;
GRANT ALL ON storage.objects TO anon, authenticated;
CREATE FUNCTION user_is_global_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT is_global_admin(auth.uid()) $$;
CREATE FUNCTION is_user_club_admin(p_club_id uuid, p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM user_clubs uc WHERE uc.club_id = p_club_id AND uc.user_id = p_user_id AND uc.role = ANY (ARRAY['club_admin', 'club_chair'])) $$;
CREATE FUNCTION add_my_profile_role(p_role text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION generate_parent_linking_code() RETURNS text LANGUAGE sql AS $$ SELECT 'x' $$;
CREATE FUNCTION verify_parent_linking_code(code text) RETURNS TABLE(player_id uuid, player_name text, team_id uuid, team_name text, squad_number integer, photo_url text, is_expired boolean) LANGUAGE sql AS $$ SELECT NULL::uuid, NULL, NULL::uuid, NULL, 0, NULL, false $$;
CREATE FUNCTION verify_player_linking_code(code text) RETURNS TABLE(player_id uuid, player_name text, team_id uuid, team_name text, squad_number integer, photo_url text) LANGUAGE sql AS $$ SELECT NULL::uuid, NULL, NULL::uuid, NULL, 0, NULL $$;

ALTER TABLE user_players ENABLE ROW LEVEL SECURITY; ALTER TABLE user_teams ENABLE ROW LEVEL SECURITY; ALTER TABLE user_clubs ENABLE ROW LEVEL SECURITY; ALTER TABLE user_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_join_codes ENABLE ROW LEVEL SECURITY; ALTER TABLE user_invitations ENABLE ROW LEVEL SECURITY; ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; ALTER TABLE drill_media ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Global admins can manage all players" ON players FOR ALL TO authenticated USING (is_global_admin(auth.uid())) WITH CHECK (is_global_admin(auth.uid()));
CREATE POLICY "Team staff can manage their team players" ON players FOR ALL USING (EXISTS (SELECT 1 FROM user_teams ut WHERE ut.team_id = players.team_id AND ut.user_id = auth.uid() AND ut.role = ANY (ARRAY['team_manager', 'team_assistant_manager', 'team_coach'])));
CREATE POLICY "Club members can view players in club teams" ON players FOR SELECT USING (EXISTS (SELECT 1 FROM teams t JOIN user_clubs uc ON uc.club_id = t.club_id WHERE t.id = players.team_id AND uc.user_id = auth.uid()));
CREATE POLICY "Users can view players in their teams" ON players FOR SELECT USING (team_id IN (SELECT user_teams.team_id FROM user_teams WHERE user_teams.user_id = auth.uid()));
CREATE POLICY "Linked users can update player card customization" ON players FOR UPDATE TO authenticated USING (is_linked_to_player(auth.uid(), id)) WITH CHECK (is_linked_to_player(auth.uid(), id));
CREATE POLICY "Users can delete their own player links" ON user_players FOR DELETE USING (user_id = auth.uid());
CREATE POLICY "Global admins can create user players" ON user_players FOR INSERT TO authenticated WITH CHECK (user_is_global_admin());
CREATE POLICY "Users can create their own player links" ON user_players FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can view their own player links" ON user_players FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can update their own player links" ON user_players FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Users can self-join as basic player" ON user_teams FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND role = 'team_player');
CREATE POLICY "Users can view their team memberships" ON user_teams FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can leave their team memberships" ON user_teams FOR DELETE TO authenticated USING (user_id = auth.uid());
CREATE POLICY user_clubs_insert ON user_clubs FOR INSERT TO authenticated WITH CHECK (is_global_admin(auth.uid()) OR is_user_club_admin(club_id, auth.uid()) OR (user_id = auth.uid() AND role = 'club_member'));
CREATE POLICY user_clubs_select ON user_clubs FOR SELECT TO authenticated USING (user_id = auth.uid() OR is_global_admin(auth.uid()) OR is_user_club_admin(club_id, auth.uid()));
CREATE POLICY "Users can manage their own staff links" ON user_staff FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own staff relationships" ON user_staff FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Team managers can create staff links" ON user_staff FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM team_staff ts JOIN user_teams ut ON ts.team_id = ut.team_id WHERE ts.id = user_staff.staff_id AND ut.user_id = auth.uid() AND ut.role = ANY (ARRAY['team_manager', 'team_assistant_manager', 'team_coach'])));
CREATE POLICY "Users can view their own staff links" ON user_staff FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Anyone can view active club join codes for joining" ON club_join_codes FOR SELECT USING (is_active = true AND expires_at > now());
CREATE POLICY "Allow authenticated users to create invitations" ON user_invitations FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "Users can create invitations" ON user_invitations FOR INSERT WITH CHECK (invited_by = auth.uid());
CREATE POLICY "Users can view invitations they sent" ON user_invitations FOR SELECT USING (invited_by = auth.uid());
CREATE POLICY "Allow authenticated users to update invitations" ON user_invitations FOR UPDATE USING (auth.uid() IS NOT NULL);
CREATE POLICY "Users can update their invitations" ON user_invitations FOR UPDATE USING (invited_by = auth.uid());
CREATE POLICY "Users can view drill media they have access to" ON storage.objects FOR SELECT USING (bucket_id = 'drill-media' AND EXISTS (SELECT 1 FROM drills d WHERE d.id::text = (storage.foldername(d.name))[1] AND d.is_public));
CREATE POLICY "Drill creators can upload media" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'drill-media' AND EXISTS (SELECT 1 FROM drills d WHERE d.id::text = (storage.foldername(d.name))[1] AND d.created_by = auth.uid()));
CREATE POLICY "Drill creators can update their media" ON storage.objects FOR UPDATE USING (false);
CREATE POLICY "Drill creators can delete their media" ON storage.objects FOR DELETE USING (false);
CREATE POLICY "Drill media follows its drill" ON drill_media FOR SELECT USING (EXISTS (SELECT 1 FROM drills d WHERE d.id = drill_id AND (d.is_public OR d.created_by = auth.uid())));

UPDATE players SET medical_conditions = 'Asthma', medical_treatment = ' ', parent_linking_code = 'AB123456', parent_linking_code_expires_at = now() + interval '1 day', linking_code = 'abc123def456' WHERE id = t.id(301);
UPDATE players SET medical_conditions = '' WHERE id = t.id(302);
UPDATE players SET parent_linking_code = 'ZZ999999', parent_linking_code_expires_at = now() - interval '1 day' WHERE id = t.id(411);
UPDATE teams SET team_join_code = 'TEAMA1' WHERE id = t.id(200);
INSERT INTO club_join_codes (club_id, code) VALUES (t.id(100), 'CLUB1');
INSERT INTO team_staff (id, team_id, name, role) VALUES (t.id(801), t.id(200), 'A coach', 'coach');
