-- 1. A team's own manager and coaches could not save changes to their team: the rule compared a membership row with itself
--    instead of with the team being changed. Club admins and global admins are unaffected.
ALTER POLICY teams_update_scoped ON public.teams
USING (
  EXISTS (
    SELECT 1 FROM public.user_teams ut
    WHERE ut.team_id = teams.id
      AND ut.user_id = auth.uid()
      AND ut.role = ANY (ARRAY['team_manager'::text, 'team_assistant_manager'::text, 'team_coach'::text])
  )
  OR (
    club_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.user_clubs uc
      WHERE uc.club_id = teams.club_id
        AND uc.user_id = auth.uid()
        AND uc.role = ANY (ARRAY['club_admin'::text, 'club_chair'::text])
    )
  )
  OR public.user_is_global_admin()
);

-- 2. Who may change a team's staff: its manager or assistant manager, an admin or chair of its club, or a global admin.
CREATE OR REPLACE FUNCTION public.can_manage_team_staff(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.user_is_global_admin()
    OR EXISTS (
      SELECT 1 FROM public.user_teams ut
      WHERE ut.team_id = p_team_id AND ut.user_id = auth.uid()
        AND ut.role IN ('team_manager', 'team_assistant_manager')
    )
    OR EXISTS (
      SELECT 1 FROM public.club_teams ct
      JOIN public.user_clubs uc ON uc.club_id = ct.club_id
      WHERE ct.team_id = p_team_id AND uc.user_id = auth.uid()
        AND uc.role IN ('club_admin', 'club_chair')
    )
  );
$$;

-- 3. Gives a person a staff role in a team: approves their request, or changes the role of someone already in the team.
--    The person must already have asked to join this team's staff or be part of the team; nobody can be pulled in from outside,
--    and nobody changes their own role.
CREATE OR REPLACE FUNCTION public.set_team_staff_member(p_team_id uuid, p_user_id uuid, p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_name text;
  v_email text;
  v_staff_role text;
  v_staff_id uuid;
BEGIN
  IF NOT public.can_manage_team_staff(p_team_id) THEN
    RAISE EXCEPTION 'Only the team''s manager, its club''s admins or a global admin can change its staff' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = v_caller THEN
    RAISE EXCEPTION 'You cannot change your own role' USING ERRCODE = '42501';
  END IF;
  IF p_role NOT IN ('team_manager', 'team_assistant_manager', 'team_coach') THEN
    RAISE EXCEPTION 'Unknown staff role' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.staff_requests sr WHERE sr.team_id = p_team_id AND sr.user_id = p_user_id)
     AND NOT EXISTS (SELECT 1 FROM public.team_staff ts WHERE ts.team_id = p_team_id AND ts.user_id = p_user_id)
     AND NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team_id AND ut.user_id = p_user_id)
  THEN
    RAISE EXCEPTION 'That person has not asked to join this team' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.user_teams
  WHERE team_id = p_team_id AND user_id = p_user_id
    AND role IN ('team_manager', 'team_assistant_manager', 'team_coach') AND role <> p_role;
  INSERT INTO public.user_teams (user_id, team_id, role)
  VALUES (p_user_id, p_team_id, p_role)
  ON CONFLICT (user_id, team_id, role) DO NOTHING;

  SELECT p.name, p.email INTO v_name, v_email FROM public.profiles p WHERE p.id = p_user_id;
  v_staff_role := CASE p_role WHEN 'team_manager' THEN 'manager' WHEN 'team_assistant_manager' THEN 'assistant_manager' ELSE 'coach' END;

  SELECT ts.id INTO v_staff_id
  FROM public.team_staff ts
  WHERE ts.team_id = p_team_id
    AND (ts.user_id = p_user_id OR (v_email IS NOT NULL AND ts.user_id IS NULL AND lower(ts.email) = lower(v_email)))
  ORDER BY (ts.user_id IS NOT NULL) DESC
  LIMIT 1;

  IF v_staff_id IS NULL THEN
    INSERT INTO public.team_staff (team_id, user_id, name, email, role)
    VALUES (p_team_id, p_user_id, COALESCE(NULLIF(btrim(v_name), ''), v_email, 'Staff member'), COALESCE(v_email, ''), v_staff_role)
    RETURNING id INTO v_staff_id;
  ELSE
    UPDATE public.team_staff SET user_id = p_user_id, role = v_staff_role, updated_at = now() WHERE id = v_staff_id;
  END IF;

  INSERT INTO public.user_staff (user_id, staff_id, relationship)
  VALUES (p_user_id, v_staff_id, 'self')
  ON CONFLICT (user_id, staff_id) DO NOTHING;

  UPDATE public.staff_requests
  SET status = 'approved', reviewed_at = now(), reviewed_by = v_caller, updated_at = now()
  WHERE team_id = p_team_id AND user_id = p_user_id AND status <> 'approved';
END;
$$;

-- 4. Takes a person off a team's staff. The last manager of a team cannot be removed, and nobody removes themselves here.
CREATE OR REPLACE FUNCTION public.remove_team_staff_member(p_team_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.can_manage_team_staff(p_team_id) THEN
    RAISE EXCEPTION 'Only the team''s manager, its club''s admins or a global admin can change its staff' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove yourself from the staff' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team_id AND ut.user_id = p_user_id AND ut.role = 'team_manager')
     AND (SELECT count(*) FROM public.user_teams ut WHERE ut.team_id = p_team_id AND ut.role = 'team_manager') <= 1
  THEN
    RAISE EXCEPTION 'A team keeps at least one manager' USING ERRCODE = '23514';
  END IF;

  DELETE FROM public.user_teams
  WHERE team_id = p_team_id AND user_id = p_user_id
    AND role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'coach', 'staff', 'helper', 'team_helper');
  DELETE FROM public.user_staff us
  USING public.team_staff ts
  WHERE us.staff_id = ts.id AND ts.team_id = p_team_id AND us.user_id = p_user_id;
  DELETE FROM public.team_staff WHERE team_id = p_team_id AND user_id = p_user_id;
  UPDATE public.staff_requests
  SET status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(), updated_at = now()
  WHERE team_id = p_team_id AND user_id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.can_manage_team_staff(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_team_staff_member(uuid, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_team_staff_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_team_staff(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_team_staff_member(uuid, uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.remove_team_staff_member(uuid, uuid) TO authenticated, service_role;