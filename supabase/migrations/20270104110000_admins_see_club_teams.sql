-- A system administrator saw every club as having no teams: they could read clubs and teams, but not the link between them.
CREATE POLICY "System administrators see club teams" ON public.club_teams FOR SELECT TO authenticated
  USING ((SELECT public.user_is_global_admin()));
