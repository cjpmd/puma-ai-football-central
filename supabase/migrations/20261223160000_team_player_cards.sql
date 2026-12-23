-- Whether a team shows its players as collector's cards. Off gives a plain profile, which older squads may prefer.
ALTER TABLE public.teams ADD COLUMN IF NOT EXISTS player_cards boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.teams.player_cards IS 'True: players are shown as cards with ratings. False: a plain profile.';
