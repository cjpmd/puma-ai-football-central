-- Follows links.sql in the same database: the rest of the live columns on players.
ALTER TABLE players ADD COLUMN comments jsonb, ADD COLUMN objectives jsonb, ADD COLUMN leave_comments text, ADD COLUMN attributes jsonb, ADD COLUMN match_stats jsonb, ADD COLUMN performance_category_id uuid,
  ADD COLUMN subscription_type text, ADD COLUMN subscription_status text, ADD COLUMN leave_date date, ADD COLUMN parent_id uuid, ADD COLUMN created_at timestamptz DEFAULT now();
ALTER TABLE players ADD COLUMN IF NOT EXISTS log_token text;
CREATE VIEW player_profiles WITH (security_invoker = true) AS SELECT id, date_of_birth, comments, objectives FROM players;
UPDATE players SET comments = '[{"text": "Works hard"}]', objectives = '[{"title": "Left foot"}]', leave_comments = 'Moved away' WHERE id IN (t.id(301), t.id(411), t.id(303));
