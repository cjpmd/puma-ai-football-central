-- Anyone attached to a team, a parent or a player included, could change or delete its session plans, event times,
-- equipment, kit list, categories and pitch bookings by asking the database directly, and take staff off its list.
-- The screens never offered it. Everyone still reads what they read before; changing it is for whoever runs the team.
-- System and club admins, who were shown Save buttons that were then refused, can now use them.

CREATE OR REPLACE FUNCTION public.training_team(p_session uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.team_id FROM public.training_sessions s WHERE s.id = p_session;
$$;
CREATE OR REPLACE FUNCTION public.training_drill_team(p_session_drill uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.team_id FROM public.training_session_drills d JOIN public.training_sessions s ON s.id = d.training_session_id WHERE d.id = p_session_drill;
$$;
CREATE OR REPLACE FUNCTION public.training_subgroup_team(p_subgroup uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.training_drill_team(g.training_session_drill_id) FROM public.drill_subgroups g WHERE g.id = p_subgroup;
$$;
-- A pitch belongs to a club: its officials look after every booking, a team's staff their own team's, on their own club's pitches.
CREATE OR REPLACE FUNCTION public.runs_facility(p_facility uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_global_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.facilities f JOIN public.user_clubs uc ON uc.club_id = f.club_id
      WHERE f.id = p_facility AND uc.user_id = auth.uid() AND uc.role IN ('club_admin', 'club_chair', 'club_secretary'))
    OR EXISTS (SELECT 1 FROM public.facilities f JOIN public.club_officials co ON co.club_id = f.club_id
      WHERE f.id = p_facility AND co.user_id = auth.uid() AND co.role IN ('admin', 'manager', 'secretary'));
$$;
CREATE OR REPLACE FUNCTION public.books_facility(p_facility uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.runs_facility(p_facility) OR (public.runs_team(p_team)
    AND EXISTS (SELECT 1 FROM public.facilities f JOIN public.teams t ON t.club_id = f.club_id WHERE f.id = p_facility AND t.id = p_team));
$$;
REVOKE ALL ON FUNCTION public.training_team(uuid), public.training_drill_team(uuid), public.training_subgroup_team(uuid),
  public.runs_facility(uuid), public.books_facility(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.training_team(uuid), public.training_drill_team(uuid), public.training_subgroup_team(uuid),
  public.runs_facility(uuid), public.books_facility(uuid, uuid) TO authenticated, service_role;

DO $$
DECLARE r record; t text; team text;
BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' AND cmd <> 'SELECT' AND tablename IN (
    'event_teams', 'event_selections', 'performance_categories', 'team_equipment', 'team_kit_items', 'training_sessions', 'training_session_drills',
    'training_session_equipment', 'training_groups', 'drill_subgroups', 'drill_subgroup_players', 'facility_availability', 'team_staff')
  LOOP EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename); END LOOP;

  FOR t, team IN VALUES ('event_teams', 'team_id'), ('event_selections', 'team_id'), ('performance_categories', 'team_id'), ('team_equipment', 'team_id'),
    ('team_kit_items', 'team_id'), ('training_sessions', 'team_id'), ('training_session_drills', 'public.training_team(training_session_id)'),
    ('training_session_equipment', 'public.training_team(training_session_id)'), ('training_groups', 'public.training_team(training_session_id)'),
    ('drill_subgroups', 'public.training_drill_team(training_session_drill_id)'), ('drill_subgroup_players', 'public.training_subgroup_team(drill_subgroup_id)')
  LOOP
    EXECUTE format('CREATE POLICY "The team reads it" ON public.%I FOR SELECT TO authenticated USING (public.is_team_member(%s) OR public.runs_team(%s))', t, team, team);
    EXECUTE format('CREATE POLICY "Whoever runs the team adds it" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.runs_team(%s))', t, team);
    EXECUTE format('CREATE POLICY "Whoever runs the team changes it" ON public.%I FOR UPDATE TO authenticated USING (public.runs_team(%s)) WITH CHECK (public.runs_team(%s))', t, team, team);
    EXECUTE format('CREATE POLICY "Whoever runs the team removes it" ON public.%I FOR DELETE TO authenticated USING (public.runs_team(%s))', t, team);
  END LOOP;
END $$;

CREATE POLICY "The club and its teams read bookings" ON public.facility_availability FOR SELECT TO authenticated
  USING (public.is_team_member(booked_by_team_id) OR public.runs_facility(facility_id) OR EXISTS (
    SELECT 1 FROM public.facilities f JOIN public.user_clubs uc ON uc.club_id = f.club_id WHERE f.id = facility_id AND uc.user_id = (SELECT auth.uid())));
CREATE POLICY "Officials and staff book pitches" ON public.facility_availability FOR INSERT TO authenticated
  WITH CHECK (public.books_facility(facility_id, booked_by_team_id));
CREATE POLICY "Officials and staff change bookings" ON public.facility_availability FOR UPDATE TO authenticated
  USING (public.runs_facility(facility_id) OR public.runs_team(booked_by_team_id)) WITH CHECK (public.books_facility(facility_id, booked_by_team_id));
CREATE POLICY "Officials and staff cancel bookings" ON public.facility_availability FOR DELETE TO authenticated
  USING (public.runs_facility(facility_id) OR public.runs_team(booked_by_team_id));

CREATE POLICY "The team reads its staff" ON public.team_staff FOR SELECT TO authenticated
  USING (public.is_team_member(team_id) OR public.runs_team(team_id));
CREATE POLICY "Whoever runs the team adds staff" ON public.team_staff FOR INSERT TO authenticated WITH CHECK (public.runs_team(team_id));
CREATE POLICY "Whoever runs the team changes staff" ON public.team_staff FOR UPDATE TO authenticated USING (public.runs_team(team_id)) WITH CHECK (public.runs_team(team_id));
CREATE POLICY "Whoever runs the team removes staff" ON public.team_staff FOR DELETE TO authenticated USING (public.runs_team(team_id));

-- Saving a line-up works out minutes, and Game Day records goals: both followed narrower lists of who is staff, so an
-- admin, or a manager missing from the staff list, was refused half way through.
CREATE POLICY "Whoever runs the team keeps minutes" ON public.event_player_stats TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND public.runs_team(e.team_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND public.runs_team(e.team_id)));
CREATE POLICY "Whoever runs the team records the match" ON public.match_events TO authenticated
  USING (public.runs_team(team_id)) WITH CHECK (public.runs_team(team_id) AND EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.team_id = match_events.team_id));
