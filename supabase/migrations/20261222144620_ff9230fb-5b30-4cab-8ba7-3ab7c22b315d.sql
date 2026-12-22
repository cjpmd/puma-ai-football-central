-- Splitting a team: only the people who run it, and the new team's staff and families can reach it.
CREATE OR REPLACE FUNCTION public.split_team(p_source_team_id uuid, p_new_team_name text, p_player_ids_for_new_team uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    new_team_id UUID;
    v_name TEXT := btrim(coalesce(p_new_team_name, ''));
    v_players UUID[] := coalesce(p_player_ids_for_new_team, ARRAY[]::uuid[]);
BEGIN
    IF NOT public.can_manage_team_staff(p_source_team_id) THEN
        RAISE EXCEPTION 'Only the team''s manager, its club''s admins or a global admin can split it' USING ERRCODE = '42501';
    END IF;
    IF v_name = '' THEN
        RAISE EXCEPTION 'The new team needs a name' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM teams WHERE id = p_source_team_id) THEN
        RAISE EXCEPTION 'Source team not found';
    END IF;

    INSERT INTO teams (
        name, age_group, season_start, season_end, year_group_id, club_id, subscription_type,
        game_format, game_duration, kit_icons, logo_url, performance_categories,
        manager_name, manager_email, manager_phone, home_location, home_latitude, home_longitude,
        privacy_settings, kit_designs, player_attributes, fa_connection,
        name_display_option, header_display_type, header_image_url
    )
    SELECT
        v_name, age_group, season_start, season_end, year_group_id, club_id, subscription_type,
        game_format, game_duration, kit_icons, logo_url, performance_categories,
        manager_name, manager_email, manager_phone, home_location, home_latitude, home_longitude,
        privacy_settings, kit_designs, player_attributes, fa_connection,
        name_display_option, header_display_type, header_image_url
    FROM teams
    WHERE id = p_source_team_id
    RETURNING id INTO new_team_id;

    UPDATE players
    SET team_id = new_team_id, updated_at = now()
    WHERE id = ANY (v_players) AND team_id = p_source_team_id;

    -- The staff run both teams to begin with.
    INSERT INTO team_staff (
        team_id, name, email, role, phone, user_id, linking_code,
        pvg_checked, pvg_checked_by, pvg_checked_at, coaching_badges, certificates, kit_sizes
    )
    SELECT
        new_team_id, name, email, role, phone, user_id, linking_code,
        pvg_checked, pvg_checked_by, pvg_checked_at, coaching_badges, certificates, kit_sizes
    FROM team_staff
    WHERE team_id = p_source_team_id;

    INSERT INTO user_teams (user_id, team_id, role)
    SELECT ut.user_id, new_team_id, ut.role
    FROM user_teams ut
    WHERE ut.team_id = p_source_team_id
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach')
    ON CONFLICT (user_id, team_id, role) DO NOTHING;

    -- The players who moved, and their families, follow them to the new team.
    INSERT INTO user_teams (user_id, team_id, role)
    SELECT DISTINCT ut.user_id, new_team_id, ut.role
    FROM user_teams ut
    JOIN user_players up ON up.user_id = ut.user_id
    WHERE ut.team_id = p_source_team_id
      AND up.player_id = ANY (v_players)
      AND ut.role NOT IN ('team_manager', 'team_assistant_manager', 'team_coach')
    ON CONFLICT (user_id, team_id, role) DO NOTHING;

    UPDATE teams
    SET team_join_code = generate_team_join_code(v_name)
    WHERE id = new_team_id;

    RETURN new_team_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.split_team(uuid, text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.split_team(uuid, text, uuid[]) TO authenticated, service_role;

-- The people of a club by name: its members and its officials. Emails are for the club's admins only.
CREATE OR REPLACE FUNCTION public.get_club_people(p_club_id uuid)
 RETURNS TABLE(kind text, id uuid, user_id uuid, role text, name text, email text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_admin boolean;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  v_admin := public.is_global_admin(v_caller) OR public.is_user_club_admin(p_club_id, v_caller);
  IF NOT v_admin
     AND NOT EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = p_club_id AND uc.user_id = v_caller)
     AND NOT EXISTS (SELECT 1 FROM public.club_officials co WHERE co.club_id = p_club_id AND co.user_id = v_caller)
  THEN
    RAISE EXCEPTION 'You are not part of this club' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT 'member'::text, uc.id, uc.user_id, uc.role, p.name, CASE WHEN v_admin THEN p.email ELSE NULL END
  FROM public.user_clubs uc
  LEFT JOIN public.profiles p ON p.id = uc.user_id
  WHERE uc.club_id = p_club_id
  UNION ALL
  SELECT 'official'::text, co.id, co.user_id, co.role, p.name, CASE WHEN v_admin THEN p.email ELSE NULL END
  FROM public.club_officials co
  LEFT JOIN public.profiles p ON p.id = co.user_id
  WHERE co.club_id = p_club_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_club_people(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_club_people(uuid) TO authenticated, service_role;

-- Adds someone who already has an account to a club by their email, as a member or as an official.
-- Answers 'added', 'already' or 'no_account'. The club's admins and chair, or a global admin.
CREATE OR REPLACE FUNCTION public.add_club_person_by_email(p_club_id uuid, p_email text, p_role text, p_official boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller uuid := auth.uid();
  v_user uuid;
  v_rows integer;
BEGIN
  IF v_caller IS NULL OR NOT (public.is_global_admin(v_caller) OR public.is_user_club_admin(p_club_id, v_caller)) THEN
    RAISE EXCEPTION 'Only the club''s admins and chair can add people to it' USING ERRCODE = '42501';
  END IF;
  IF p_official AND p_role NOT IN ('admin', 'chair', 'secretary') THEN
    RAISE EXCEPTION 'Unknown official role' USING ERRCODE = '22023';
  END IF;
  IF NOT p_official AND p_role NOT IN ('club_admin', 'club_chair', 'club_secretary', 'club_member') THEN
    RAISE EXCEPTION 'Unknown club role' USING ERRCODE = '22023';
  END IF;

  SELECT p.id INTO v_user FROM public.profiles p WHERE lower(p.email) = lower(btrim(p_email)) LIMIT 1;
  IF v_user IS NULL THEN
    RETURN 'no_account';
  END IF;

  IF p_official THEN
    INSERT INTO public.club_officials (club_id, user_id, role, assigned_by)
    VALUES (p_club_id, v_user, p_role, v_caller)
    ON CONFLICT (club_id, user_id, role) DO NOTHING;
  ELSE
    INSERT INTO public.user_clubs (user_id, club_id, role)
    VALUES (v_user, p_club_id, p_role)
    ON CONFLICT (user_id, club_id, role) DO NOTHING;
  END IF;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN CASE WHEN v_rows > 0 THEN 'added' ELSE 'already' END;
END;
$function$;

REVOKE ALL ON FUNCTION public.add_club_person_by_email(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_club_person_by_email(uuid, text, text, boolean) TO authenticated, service_role;