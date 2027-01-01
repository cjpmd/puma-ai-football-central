-- What the live tables have and the cut-down copy doesn't.
ALTER TABLE events ADD COLUMN IF NOT EXISTS end_time time;
ALTER TABLE user_teams ADD COLUMN IF NOT EXISTS through_academy boolean NOT NULL DEFAULT false;
ALTER TABLE players ALTER COLUMN id SET DEFAULT gen_random_uuid();
CREATE TABLE IF NOT EXISTS event_availability (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, user_id uuid, player_id uuid, role text, status text);
CREATE TABLE IF NOT EXISTS event_invitations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid, user_id uuid, invitee_type text, player_id uuid, staff_id uuid);
CREATE TABLE IF NOT EXISTS player_call_ups (player_id uuid, event_id uuid, status text);
