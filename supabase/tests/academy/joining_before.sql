-- What the live tables have and the cut-down copy doesn't.
ALTER TABLE teams ADD COLUMN IF NOT EXISTS season_start date;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE academy_rulebooks ADD COLUMN IF NOT EXISTS new_year_on text;
CREATE TABLE IF NOT EXISTS team_kit_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), team_id uuid, name text, category text, available_sizes jsonb NOT NULL DEFAULT '[]');
-- As 20270112090000_academy_runs_its_teams.sql leaves them: a place held through the academy isn't a job with the team.
CREATE OR REPLACE FUNCTION public.cares_on_team_trips(p_team uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND NOT ut.through_academy
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
      AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_coach', 'physio', 'academy_welfare_officer', 'welfare_officer'])));
$$;
CREATE OR REPLACE FUNCTION public.sees_player_medical(p_player uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.runs_team(p.team_id)) $$;
GRANT EXECUTE ON FUNCTION public.sees_player_medical(uuid) TO authenticated;
DROP POLICY IF EXISTS player_medical_read ON public.player_medical;
DROP POLICY IF EXISTS player_medical_write ON public.player_medical;
CREATE POLICY player_medical_read ON public.player_medical FOR SELECT TO authenticated USING (public.sees_player_medical(player_id) OR public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY player_medical_write ON public.player_medical FOR ALL TO authenticated
  USING (public.sees_player_medical(player_id) OR public.answers_for_player(player_id)) WITH CHECK (public.sees_player_medical(player_id) OR public.answers_for_player(player_id));
