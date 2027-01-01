-- The demo club's invented players have no parents to say yes to a tracker, so its numbers could never be shown.
-- This lists which of them count as having a yes. It can hold nobody else: only the demo's own ids fit.
-- A real answer always comes first, so a no still wins and an adult still answers alone.
CREATE TABLE public.demo_tracker_yes (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE CHECK (player_id::text LIKE 'de300000-0000-4000-8000-%')
);
ALTER TABLE public.demo_tracker_yes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_tracker_yes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.demo_tracker_yes TO service_role;

CREATE OR REPLACE FUNCTION public.permission_state(p_player uuid, p_kind text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH answers AS (
    SELECT a.agrees, a.child_asked, up.relationship FROM public.player_permissions a
    JOIN public.user_players up ON up.player_id = a.player_id AND up.user_id = a.user_id WHERE a.player_id = p_player AND a.kind = p_kind
  )
  SELECT CASE
    -- An adult answers alone, whatever a parent said before or since.
    WHEN EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND p.date_of_birth <= (current_date - interval '18 years')::date)
      THEN COALESCE((SELECT CASE bool_and(agrees) WHEN true THEN 'yes' WHEN false THEN 'no' END FROM answers WHERE relationship = 'self'), 'waiting')
    WHEN EXISTS (SELECT 1 FROM answers WHERE NOT agrees) THEN 'no'
    WHEN EXISTS (SELECT 1 FROM answers WHERE relationship IS DISTINCT FROM 'self' AND child_asked) THEN 'yes'
    WHEN p_kind = 'tracker' AND EXISTS (SELECT 1 FROM public.demo_tracker_yes d WHERE d.player_id = p_player) THEN 'yes'
    ELSE 'waiting' END;
$$;
