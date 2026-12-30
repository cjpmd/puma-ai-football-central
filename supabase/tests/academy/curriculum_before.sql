-- What the live tables have and the cut-down copy doesn't.
ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time time;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS age_group text;
