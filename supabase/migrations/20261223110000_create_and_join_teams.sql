-- Starting a team and joining one, each in a single step that either happens whole or not at all.
-- Both act only on the signed-in person. Before this, the app wrote each row itself: the rule on user_teams lets people add
-- themselves as a player and nothing else, so a new team could be left without its manager and a parent without their team.

-- Adds a role to the signed-in person's profile. A new account starts as "player", which gives way to what they really are.
CREATE OR REPLACE FUNCTION public.add_my_profile_role(p_role text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_roles text[];
BEGIN
  IF v_user IS NULL OR p_role NOT IN ('player', 'parent', 'coach', 'team_manager', 'pending_staff') THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(p.roles, ARRAY[]::text[]) INTO v_roles FROM public.profiles p WHERE p.id = v_user;
  IF NOT FOUND OR p_role = ANY (v_roles) THEN
    RETURN;
  END IF;
  IF v_roles = ARRAY['player']
     AND NOT EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = v_user AND up.relationship = 'self')
  THEN
    v_roles := ARRAY[]::text[];
  END IF;
  IF p_role = 'pending_staff' AND cardinality(v_roles) > 0 THEN
    RETURN;
  END IF;
  IF p_role IN ('coach', 'team_manager') THEN
    v_roles := array_remove(v_roles, 'pending_staff');
  END IF;
  UPDATE public.profiles SET roles = v_roles || p_role WHERE id = v_user;
END;
$$;

-- Starts a team with the signed-in person as its manager, and gives it a join code to hand out.
CREATE OR REPLACE FUNCTION public.create_my_team(p_name text, p_age_group text, p_game_format text)
RETURNS TABLE (team_id uuid, join_code text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_name text := btrim(COALESCE(p_name, ''));
  v_age text := btrim(COALESCE(p_age_group, ''));
  v_team uuid;
  v_code text;
  v_person text;
  v_email text;
  v_staff uuid;
  -- A season runs from August to June; from July on, the coming one.
  v_start integer := EXTRACT(year FROM current_date)::integer - CASE WHEN EXTRACT(month FROM current_date) < 7 THEN 1 ELSE 0 END;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  IF v_name = '' OR length(v_name) > 100 OR v_age = '' OR length(v_age) > 20
     OR COALESCE(p_game_format, '') NOT IN ('3-a-side', '4-a-side', '5-a-side', '7-a-side', '9-a-side', '11-a-side')
  THEN
    RAISE EXCEPTION 'team_details' USING ERRCODE = '22023';
  END IF;

  -- The team matters more than its code: staff can make one in Team settings.
  BEGIN
    v_code := public.generate_team_join_code(v_name);
  EXCEPTION WHEN OTHERS THEN
    v_code := NULL;
  END;

  INSERT INTO public.teams (name, age_group, game_format, season_start, season_end, subscription_type, team_join_code, team_join_code_expires_at)
  VALUES (v_name, v_age, p_game_format, make_date(v_start, 8, 1), make_date(v_start + 1, 6, 30), 'free',
          v_code, CASE WHEN v_code IS NULL THEN NULL ELSE now() + interval '1 year' END)
  RETURNING id INTO v_team;

  INSERT INTO public.user_teams (user_id, team_id, role)
  SELECT v_user, v_team, 'team_manager'
  WHERE NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = v_user AND ut.team_id = v_team AND ut.role = 'team_manager');

  SELECT p.name, p.email INTO v_person, v_email FROM public.profiles p WHERE p.id = v_user;
  INSERT INTO public.team_staff (team_id, user_id, name, email, role)
  VALUES (v_team, v_user, COALESCE(NULLIF(btrim(v_person), ''), v_email, 'Manager'), COALESCE(v_email, ''), 'manager')
  RETURNING id INTO v_staff;
  INSERT INTO public.user_staff (user_id, staff_id, relationship) VALUES (v_user, v_staff, 'self');

  PERFORM public.add_my_profile_role('team_manager');
  RETURN QUERY SELECT v_team, v_code;
END;
$$;

-- Joins the signed-in person to a team.
--   As 'parent' or 'player', p_code is that player's parent code or own code; p_team_code, when given, must be the same team's.
--   As 'staff', p_code is the team's join code. Someone the team already listed by email is let straight in, but only when they
--   proved the address by opening our email; everyone else waits for the team's staff to approve them.
CREATE OR REPLACE FUNCTION public.join_team_with_code(p_as text, p_code text, p_team_code text DEFAULT NULL)
RETURNS TABLE (team_id uuid, team_name text, player_id uuid, player_name text, pending boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(COALESCE(p_code, ''), '\s', '', 'g'));
  v_team_code text := upper(regexp_replace(COALESCE(p_team_code, ''), '\s', '', 'g'));
  v_team uuid;
  v_team_name text;
  v_expires timestamptz;
  v_player uuid;
  v_player_name text;
  v_role text;
  v_pending boolean := false;
  v_person text;
  v_email text;
  v_proven boolean;
  v_staff uuid;
  v_staff_role text;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  IF p_as IS NULL OR p_as NOT IN ('parent', 'player', 'staff') THEN
    RAISE EXCEPTION 'join_as' USING ERRCODE = '22023';
  END IF;
  IF length(v_code) < 4 THEN
    RAISE EXCEPTION 'code_unknown' USING ERRCODE = 'P0002';
  END IF;

  IF p_as = 'staff' THEN
    SELECT t.id, t.name, t.team_join_code_expires_at INTO v_team, v_team_name, v_expires
    FROM public.teams t WHERE upper(t.team_join_code) = v_code LIMIT 1;
  ELSIF p_as = 'parent' THEN
    SELECT p.id, p.name, p.parent_linking_code_expires_at, t.id, t.name INTO v_player, v_player_name, v_expires, v_team, v_team_name
    FROM public.players p JOIN public.teams t ON t.id = p.team_id
    WHERE upper(p.parent_linking_code) = v_code AND p.status = 'active' LIMIT 1;
  ELSE
    SELECT p.id, p.name, t.id, t.name INTO v_player, v_player_name, v_team, v_team_name
    FROM public.players p JOIN public.teams t ON t.id = p.team_id
    WHERE upper(p.linking_code) = v_code AND p.status = 'active' LIMIT 1;
  END IF;
  IF v_team IS NULL THEN
    RAISE EXCEPTION 'code_unknown' USING ERRCODE = 'P0002';
  END IF;
  IF v_expires IS NOT NULL AND v_expires < now() THEN
    RAISE EXCEPTION 'code_expired' USING ERRCODE = '22023';
  END IF;
  IF v_team_code <> '' AND p_as <> 'staff'
     AND NOT EXISTS (SELECT 1 FROM public.teams t WHERE t.id = v_team AND upper(t.team_join_code) = v_team_code)
  THEN
    RAISE EXCEPTION 'other_team' USING ERRCODE = '22023';
  END IF;

  IF p_as = 'staff' THEN
    IF EXISTS (
      SELECT 1 FROM public.user_teams ut
      WHERE ut.team_id = v_team AND ut.user_id = v_user AND ut.role NOT IN ('team_parent', 'team_player', 'parent', 'player')
    ) THEN
      RAISE EXCEPTION 'already_staff' USING ERRCODE = '23505';
    END IF;

    SELECT p.name INTO v_person FROM public.profiles p WHERE p.id = v_user;
    -- An address is proven only when a confirmation email went out and was opened; accounts let in without one prove nothing.
    SELECT u.email, (u.email_confirmed_at IS NOT NULL AND u.confirmation_sent_at IS NOT NULL) INTO v_email, v_proven
    FROM auth.users u WHERE u.id = v_user;

    IF v_proven THEN
      SELECT ts.id, ts.role INTO v_staff, v_staff_role
      FROM public.team_staff ts
      WHERE ts.team_id = v_team AND ts.user_id IS NULL AND lower(btrim(ts.email)) = lower(v_email)
      LIMIT 1;
    END IF;

    IF v_staff IS NOT NULL THEN
      v_role := CASE v_staff_role WHEN 'manager' THEN 'team_manager' WHEN 'assistant_manager' THEN 'team_assistant_manager' ELSE 'team_coach' END;
      UPDATE public.team_staff ts SET user_id = v_user, updated_at = now() WHERE ts.id = v_staff;
      INSERT INTO public.user_staff (user_id, staff_id, relationship)
      SELECT v_user, v_staff, 'self'
      WHERE NOT EXISTS (SELECT 1 FROM public.user_staff us WHERE us.user_id = v_user AND us.staff_id = v_staff);
      UPDATE public.staff_requests sr SET status = 'approved', updated_at = now()
      WHERE sr.team_id = v_team AND sr.user_id = v_user AND sr.status = 'pending';
    ELSE
      v_pending := true;
      -- One request per person and team: asking again after a no puts the same one back in front of the staff.
      UPDATE public.staff_requests sr
      SET status = 'pending', requested_at = now(), reviewed_at = NULL, reviewed_by = NULL, updated_at = now()
      WHERE sr.team_id = v_team AND sr.user_id = v_user AND sr.status <> 'pending';
      INSERT INTO public.staff_requests (team_id, user_id, name, email, status)
      SELECT v_team, v_user, COALESCE(NULLIF(btrim(v_person), ''), v_email, 'Origin Sports member'), COALESCE(v_email, ''), 'pending'
      WHERE NOT EXISTS (SELECT 1 FROM public.staff_requests sr WHERE sr.team_id = v_team AND sr.user_id = v_user);
    END IF;
  ELSE
    v_role := CASE p_as WHEN 'parent' THEN 'team_parent' ELSE 'team_player' END;
    INSERT INTO public.user_players (user_id, player_id, relationship, created_by, creation_method)
    SELECT v_user, v_player, CASE p_as WHEN 'parent' THEN 'parent' ELSE 'self' END, v_user, 'signup_code'
    WHERE NOT EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = v_user AND up.player_id = v_player);
  END IF;

  IF v_role IS NOT NULL THEN
    INSERT INTO public.user_teams (user_id, team_id, role)
    SELECT v_user, v_team, v_role
    WHERE NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = v_user AND ut.team_id = v_team AND ut.role = v_role);
  END IF;

  PERFORM public.add_my_profile_role(
    CASE WHEN v_pending THEN 'pending_staff' WHEN p_as = 'staff' THEN CASE v_role WHEN 'team_manager' THEN 'team_manager' ELSE 'coach' END ELSE p_as END
  );

  -- The staff's list of who used which code never holds a child's own code.
  INSERT INTO public.team_code_usage (team_id, code_used, user_id, role_joined)
  VALUES (v_team, CASE WHEN p_as = 'staff' THEN v_code WHEN v_team_code <> '' THEN v_team_code ELSE p_as || ' code' END, v_user, p_as);

  RETURN QUERY SELECT v_team, v_team_name, v_player, v_player_name, v_pending;
END;
$$;

REVOKE ALL ON FUNCTION public.add_my_profile_role(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_my_team(text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_team_with_code(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_my_team(text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_team_with_code(text, text, text) TO authenticated, service_role;
