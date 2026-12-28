-- The rules on individual training were written inside one another: drills asked about sessions, which asked about
-- plans, which asked about players and teams. The database unfolds every layer before it can start, so opening one
-- plan took seconds and over a gigabyte of memory. Who may see and change what is the same as before; it is now
-- asked once, by a function.

CREATE OR REPLACE FUNCTION public.coaches_player(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.user_teams ut ON ut.team_id = p.team_id
    WHERE p.id = p_player AND ut.user_id = auth.uid() AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach'));
$$;
CREATE OR REPLACE FUNCTION public.is_or_parents(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p_player AND up.user_id = auth.uid());
$$;
-- Change a plan: its coach, the player and their parents, a system administrator.
CREATE OR REPLACE FUNCTION public.changes_own_training(p_plan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = p_plan
    AND (public.is_global_admin_secure() OR p.coach_id = auth.uid() OR public.is_or_parents(p.player_id)));
$$;
-- See what is in a plan: those, and the team's coaches unless it is kept private.
CREATE OR REPLACE FUNCTION public.sees_own_training(p_plan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = p_plan
    AND (public.is_global_admin_secure() OR p.coach_id = auth.uid() OR public.is_or_parents(p.player_id)
      OR (p.visibility IN ('coach', 'teamStaff') AND public.coaches_player(p.player_id))));
$$;
CREATE OR REPLACE FUNCTION public.own_training_of(p_session uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT s.plan_id FROM public.individual_training_sessions s WHERE s.id = p_session;
$$;
REVOKE ALL ON FUNCTION public.coaches_player(uuid), public.is_or_parents(uuid), public.changes_own_training(uuid),
  public.sees_own_training(uuid), public.own_training_of(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.coaches_player(uuid), public.is_or_parents(uuid), public.changes_own_training(uuid),
  public.sees_own_training(uuid), public.own_training_of(uuid) TO authenticated, service_role;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' AND tablename IN (
    'individual_training_plans', 'individual_training_sessions', 'individual_session_drills', 'individual_session_completions',
    'individual_progress_milestones', 'individual_plan_assignments', 'individual_training_analytics',
    'individual_performance_correlations', 'ai_training_recommendations', 'training_plan_players')
  LOOP EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename); END LOOP;
END $$;

-- The plan itself. Its own columns are read directly: a new row cannot be looked up yet.
CREATE POLICY "See own training" ON public.individual_training_plans FOR SELECT TO authenticated USING (
  coach_id = (SELECT auth.uid()) OR created_by = (SELECT auth.uid()) OR (SELECT public.is_global_admin_secure())
  OR public.is_or_parents(player_id) OR (visibility IN ('coach', 'teamStaff') AND public.coaches_player(player_id)));
CREATE POLICY "Start own training" ON public.individual_training_plans FOR INSERT TO authenticated WITH CHECK (
  (SELECT public.is_global_admin_secure()) OR public.is_or_parents(player_id)
  OR (coach_id = (SELECT auth.uid()) AND public.coaches_player(player_id)));
CREATE POLICY "Change own training" ON public.individual_training_plans FOR UPDATE TO authenticated
  USING (coach_id = (SELECT auth.uid()) OR (SELECT public.is_global_admin_secure()) OR public.is_or_parents(player_id))
  WITH CHECK (coach_id = (SELECT auth.uid()) OR (SELECT public.is_global_admin_secure()) OR public.is_or_parents(player_id));
CREATE POLICY "Remove own training" ON public.individual_training_plans FOR DELETE TO authenticated
  USING (coach_id = (SELECT auth.uid()) OR (SELECT public.is_global_admin_secure()) OR public.is_or_parents(player_id));

DO $$
DECLARE t text; plan text;
BEGIN
  FOREACH t IN ARRAY ARRAY['individual_training_sessions', 'individual_progress_milestones', 'individual_session_drills', 'individual_session_completions'] LOOP
    plan := CASE WHEN t IN ('individual_session_drills', 'individual_session_completions') THEN 'public.own_training_of(session_id)' ELSE 'plan_id' END;
    EXECUTE format('CREATE POLICY "See own training" ON public.%I FOR SELECT TO authenticated USING (public.sees_own_training(%s))', t, plan);
    EXECUTE format('CREATE POLICY "Add to own training" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.changes_own_training(%s))', t, plan);
    EXECUTE format('CREATE POLICY "Change own training" ON public.%I FOR UPDATE TO authenticated USING (public.changes_own_training(%s)) WITH CHECK (public.changes_own_training(%s))', t, plan, plan);
    EXECUTE format('CREATE POLICY "Remove from own training" ON public.%I FOR DELETE TO authenticated USING (public.changes_own_training(%s))', t, plan);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['individual_training_analytics', 'individual_performance_correlations', 'ai_training_recommendations'] LOOP
    EXECUTE format('CREATE POLICY "See own training" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.is_global_admin_secure()) OR public.is_or_parents(player_id) OR public.coaches_player(player_id))', t);
    EXECUTE format('CREATE POLICY "Manage own training" ON public.%I TO authenticated USING ((SELECT public.is_global_admin_secure()) OR public.coaches_player(player_id)%s) WITH CHECK ((SELECT public.is_global_admin_secure()) OR public.coaches_player(player_id)%s)',
      t, CASE WHEN t = 'ai_training_recommendations' THEN ' OR public.is_or_parents(player_id)' ELSE '' END, CASE WHEN t = 'ai_training_recommendations' THEN ' OR public.is_or_parents(player_id)' ELSE '' END);
  END LOOP;
END $$;

-- Who set a plan as work. Before, anyone could attach themselves to any plan; now only to one they can see.
CREATE OR REPLACE FUNCTION public.coaches_own_training(p_plan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.is_global_admin_secure() OR EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = p_plan AND p.coach_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.coaches_own_training(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.coaches_own_training(uuid) TO authenticated, service_role;
CREATE POLICY "See own training" ON public.individual_plan_assignments FOR SELECT TO authenticated
  USING (assigned_by = (SELECT auth.uid()) OR public.changes_own_training(plan_id));
CREATE POLICY "Set own training" ON public.individual_plan_assignments FOR INSERT TO authenticated
  WITH CHECK (public.coaches_own_training(plan_id) OR (assigned_by = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = plan_id)));
CREATE POLICY "Change own training" ON public.individual_plan_assignments FOR UPDATE TO authenticated
  USING (assigned_by = (SELECT auth.uid()) OR public.coaches_own_training(plan_id))
  WITH CHECK (assigned_by = (SELECT auth.uid()) OR public.coaches_own_training(plan_id));
CREATE POLICY "Remove own training" ON public.individual_plan_assignments FOR DELETE TO authenticated
  USING (assigned_by = (SELECT auth.uid()) OR public.coaches_own_training(plan_id));

CREATE POLICY "Manage own training" ON public.training_plan_players TO authenticated
  USING (public.coaches_player(player_id) AND EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = plan_id))
  WITH CHECK (public.coaches_player(player_id) AND EXISTS (SELECT 1 FROM public.individual_training_plans p WHERE p.id = plan_id));
