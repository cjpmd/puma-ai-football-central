ALTER TABLE public.event_availability ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.device_tokens ADD COLUMN IF NOT EXISTS app_id text;

ALTER TABLE public.user_invitations ALTER COLUMN invited_by DROP NOT NULL;
ALTER TABLE public.individual_plan_assignments ALTER COLUMN assigned_by DROP NOT NULL;
ALTER TABLE public.team_individual_training_overview ALTER COLUMN coach_id DROP NOT NULL;
ALTER TABLE public.team_coaching_insights ALTER COLUMN coach_id DROP NOT NULL;
ALTER TABLE public.club_join_codes ALTER COLUMN created_by DROP NOT NULL;

-- Run by the backend just before an account is removed: the club's records stay, without naming the person.
CREATE OR REPLACE FUNCTION public.detach_account_references(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  r record;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id is required';
  END IF;

  -- A player's shared reply belongs to the player, not to the account that first saved it.
  UPDATE public.event_availability
     SET user_id = NULL
   WHERE user_id = p_user_id AND player_id IS NOT NULL;

  FOR r IN
    SELECT c.conrelid::regclass::text AS tbl, a.attname AS col
      FROM pg_catalog.pg_constraint c
      JOIN pg_catalog.pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f'
       AND c.confrelid IN ('auth.users'::regclass, 'public.profiles'::regclass)
       AND c.confdeltype IN ('a', 'r')
       AND pg_catalog.array_length(c.conkey, 1) = 1
       AND c.connamespace = 'public'::regnamespace
       AND NOT a.attnotnull
  LOOP
    EXECUTE pg_catalog.format('UPDATE %s SET %I = NULL WHERE %I = $1', r.tbl, r.col, r.col) USING p_user_id;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.detach_account_references(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.detach_account_references(uuid) TO service_role;