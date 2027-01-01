-- What the live tables have and the cut-down copy doesn't.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone text, ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE team_staff ADD COLUMN IF NOT EXISTS name text, ADD COLUMN IF NOT EXISTS role text, ADD COLUMN IF NOT EXISTS user_id uuid;
-- As 20270112090000_academy_runs_its_teams.sql leaves it.
CREATE OR REPLACE FUNCTION public.follows_academy_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.studies_academy_team(p_team) OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
    AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio', 'academy_welfare_officer', 'welfare_officer', 'education_officer', 'psychologist', 'nutritionist']));
$$;
