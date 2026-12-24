-- The parts of the live database that the academy stands on, cut down to what its rules read. For tests only.
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
-- As on Supabase: new tables and functions are open to every role until a migration says otherwise.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;

CREATE TABLE profiles (id uuid PRIMARY KEY, name text, email text, roles text[]);
CREATE TABLE clubs (id uuid PRIMARY KEY, name text);
CREATE TABLE teams (id uuid PRIMARY KEY, club_id uuid, name text, name_display_option text);
CREATE TABLE club_teams (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid, team_id uuid);
CREATE TABLE user_clubs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, club_id uuid, role text);
CREATE TABLE user_teams (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, team_id uuid, role text);
CREATE TABLE players (id uuid PRIMARY KEY, team_id uuid REFERENCES teams(id), name text, squad_number int, photo_url text, type text DEFAULT 'outfield',
  date_of_birth date DEFAULT DATE '2012-06-01', availability text DEFAULT 'green', status text DEFAULT 'active', performance_summary jsonb, medical_conditions text, parent_linking_code text);
CREATE TABLE user_players (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, player_id uuid, relationship text);
CREATE FUNCTION is_global_admin(user_uuid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM profiles WHERE id = user_uuid AND 'global_admin' = ANY(roles)) $$;
CREATE FUNCTION is_linked_to_player(user_uuid uuid, player_uuid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM user_players WHERE user_id = user_uuid AND player_id = player_uuid) $$;
CREATE FUNCTION update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
ALTER TABLE players ENABLE ROW LEVEL SECURITY;
CREATE TABLE events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, title text, opponent text, date date, event_type text);
CREATE TABLE event_player_stats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, player_id uuid, minutes_played int, position text);
