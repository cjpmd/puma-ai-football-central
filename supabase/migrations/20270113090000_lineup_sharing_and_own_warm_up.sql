-- One match's line-up can be shown to families, or kept to the staff, whatever the team's settings say. Empty follows the settings.
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS lineup_shared boolean;
COMMENT ON COLUMN public.events.lineup_shared IS 'Whether players and parents see this match''s line-up. Null: as the team''s privacy settings say. Staff always do.';

-- What a team's own warm-up is.
ALTER TABLE public.session_care ADD COLUMN IF NOT EXISTS warm_up_plan text;
ALTER TABLE public.session_care DROP CONSTRAINT IF EXISTS session_care_warm_up_plan_length;
ALTER TABLE public.session_care ADD CONSTRAINT session_care_warm_up_plan_length CHECK (char_length(warm_up_plan) <= 1000);
GRANT INSERT (warm_up_plan), UPDATE (warm_up_plan) ON public.session_care TO authenticated;

-- The team's choice of names is now for picking the team only, and every team starts from first names. Until now the
-- table itself started new teams on surnames, which nobody had chosen.
ALTER TABLE public.teams ALTER COLUMN name_display_option SET DEFAULT 'firstName';
UPDATE public.teams SET name_display_option = 'firstName' WHERE name_display_option IS DISTINCT FROM 'firstName';
