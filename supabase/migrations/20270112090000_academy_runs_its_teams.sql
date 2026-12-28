-- Whoever leads an academy runs every one of its teams: fixtures, squads, staff and families, as each team's own manager does.
-- They are given a place in each team by the database, marked so that nobody mistakes it for a job with that team:
-- it isn't listed with the staff, isn't asked to every match, and goes when the role or the squad does.
ALTER TABLE public.user_teams ADD COLUMN through_academy boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.user_teams.through_academy IS 'Kept by the database for people who lead the team''s academy. Never a member of the team''s own staff.';

CREATE FUNCTION public.leads_team_academy(p_user uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.user_academies ua ON ua.academy_id = s.academy_id
    WHERE s.team_id = p_team AND ua.user_id = p_user AND ua.role IN ('head_of_academy', 'academy_admin')
      AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (ua.team_ids IS NULL OR s.team_id = ANY (ua.team_ids)));
$$;
CREATE FUNCTION public.set_academy_places(p_academy uuid DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
  DELETE FROM public.user_teams ut WHERE ut.through_academy AND NOT public.leads_team_academy(ut.user_id, ut.team_id)
    AND (p_academy IS NULL OR ut.team_id IN (SELECT s.team_id FROM public.academy_squads s WHERE s.academy_id = p_academy));
  INSERT INTO public.user_teams (user_id, team_id, role, through_academy)
  SELECT DISTINCT ua.user_id, s.team_id, 'team_manager', true
  FROM public.academy_squads s JOIN public.user_academies ua ON ua.academy_id = s.academy_id JOIN public.teams t ON t.id = s.team_id JOIN public.profiles p ON p.id = ua.user_id
  WHERE (p_academy IS NULL OR s.academy_id = p_academy) AND public.leads_team_academy(ua.user_id, s.team_id)
    AND NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = ua.user_id AND ut.team_id = s.team_id AND ut.role = 'team_manager');
$$;
CREATE FUNCTION public.keep_academy_places()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF TG_TABLE_NAME = 'academy_squads' THEN
      DELETE FROM public.user_teams ut WHERE ut.team_id = OLD.team_id AND ut.through_academy AND NOT public.leads_team_academy(ut.user_id, ut.team_id);
    END IF;
    PERFORM public.set_academy_places(OLD.academy_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN PERFORM public.set_academy_places(NEW.academy_id); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER keep_academy_places AFTER INSERT OR UPDATE OR DELETE ON public.user_academies FOR EACH ROW EXECUTE FUNCTION public.keep_academy_places();
CREATE TRIGGER keep_academy_places AFTER INSERT OR UPDATE OR DELETE ON public.academy_squads FOR EACH ROW EXECUTE FUNCTION public.keep_academy_places();

-- Someone who is made the team's own manager keeps one place, now their own; someone who stops being it keeps the academy's.
CREATE FUNCTION public.own_place_over_academy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF NOT NEW.through_academy THEN
    UPDATE public.user_teams SET through_academy = false, updated_at = now()
    WHERE user_id = NEW.user_id AND team_id = NEW.team_id AND role = NEW.role AND through_academy;
    IF FOUND THEN RETURN NULL; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER own_place_over_academy BEFORE INSERT ON public.user_teams FOR EACH ROW EXECUTE FUNCTION public.own_place_over_academy();
CREATE FUNCTION public.academy_place_after_own()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  IF OLD.role = 'team_manager' AND EXISTS (SELECT 1 FROM public.teams t WHERE t.id = OLD.team_id) AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = OLD.user_id)
     AND public.leads_team_academy(OLD.user_id, OLD.team_id) THEN
    INSERT INTO public.user_teams (user_id, team_id, role, through_academy) VALUES (OLD.user_id, OLD.team_id, 'team_manager', true) ON CONFLICT (user_id, team_id, role) DO NOTHING;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER academy_place_after_own AFTER DELETE ON public.user_teams FOR EACH ROW EXECUTE FUNCTION public.academy_place_after_own();
SELECT public.set_academy_places();
DO $do$
BEGIN
  -- A role can end on a day when nobody saves anything.
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('set-academy-places', '7 0,1 * * *', 'SELECT public.set_academy_places()');
  END IF;
END $do$;

-- An administrator arranges teams and never needs a child's health. The head of academy, a team's own staff and the club's officials read it as before.
CREATE FUNCTION public.runs_team_as_administrator(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT NOT public.is_global_admin(auth.uid())
    AND EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND ut.through_academy)
    AND NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy']))
    AND NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND NOT ut.through_academy
      AND ut.role IN ('team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'))
    AND NOT EXISTS (SELECT 1 FROM public.teams t JOIN public.user_clubs uc ON uc.club_id = t.club_id WHERE t.id = p_team AND uc.user_id = auth.uid() AND uc.role IN ('club_admin', 'club_chair'));
$$;
CREATE FUNCTION public.sees_player_medical(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.runs_team(p.team_id) AND NOT public.runs_team_as_administrator(p.team_id));
$$;
DROP POLICY player_medical_read ON public.player_medical;
DROP POLICY player_medical_write ON public.player_medical;
CREATE POLICY player_medical_read ON public.player_medical FOR SELECT TO authenticated USING (public.sees_player_medical(player_id) OR public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY player_medical_write ON public.player_medical FOR ALL TO authenticated
  USING (public.sees_player_medical(player_id) OR public.answers_for_player(player_id)) WITH CHECK (public.sees_player_medical(player_id) OR public.answers_for_player(player_id));

-- Where a place held through the academy is not the same as a job with the team.
CREATE OR REPLACE FUNCTION public.cares_on_team_trips(p_team uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND NOT ut.through_academy
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
      AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy', 'academy_coach', 'physio', 'academy_welfare_officer', 'welfare_officer'])));
$function$;
CREATE OR REPLACE FUNCTION public.manages_team_sharing(p_team uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid() AND NOT ut.through_academy AND ut.role IN ('team_manager', 'manager', 'admin'))
    OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['head_of_academy']));
$function$;
CREATE OR REPLACE FUNCTION public.academy_staff(p_academy uuid)
 RETURNS TABLE(user_id uuid, person_name text, roles text[], coaches boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  WITH found AS (
    SELECT ua.user_id, ua.role, ua.role IN ('head_of_academy', 'academy_coach') AS coach FROM public.user_academies ua
    WHERE ua.academy_id = p_academy AND ua.role <> 'scout' AND (ua.ends_on IS NULL OR ua.ends_on >= current_date)
    UNION ALL
    SELECT ut.user_id, 'academy_coach', true FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id
    WHERE s.academy_id = p_academy AND NOT ut.through_academy AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')
  )
  SELECT f.user_id, COALESCE(NULLIF(btrim(p.name), ''), p.email), array_agg(DISTINCT f.role), bool_or(f.coach)
  FROM found f JOIN public.profiles p ON p.id = f.user_id
  WHERE public.is_academy_head(p_academy) OR public.is_academy_member(p_academy, ARRAY['academy_coach', 'academy_staff', 'academy_welfare_officer', 'welfare_officer', 'physio', 'analyst',
    'nutritionist', 'education_officer', 'psychologist']) OR public.coaches_in_academy(p_academy)
  GROUP BY f.user_id, p.name, p.email ORDER BY 2;
$function$;
CREATE OR REPLACE FUNCTION public.is_me_in_academy(p_academy uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT p_user = auth.uid() AND (public.is_academy_member(p_academy)
    OR EXISTS (SELECT 1 FROM public.user_teams ut JOIN public.academy_squads s ON s.team_id = ut.team_id WHERE s.academy_id = p_academy AND ut.user_id = p_user AND NOT ut.through_academy
      AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach')));
$function$;
CREATE OR REPLACE FUNCTION public.event_people(p_events uuid[], p_user uuid DEFAULT NULL::uuid)
 RETURNS TABLE(event_id uuid, user_id uuid, player_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH e AS (
    SELECT x.id, x.team_id, EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = x.id) AS picked
    FROM public.events x WHERE x.id = ANY (p_events))
  SELECT e.id, up.user_id, p.id
  FROM public.user_players up JOIN public.players p ON p.id = up.player_id
    JOIN e ON CASE WHEN e.picked THEN EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id) ELSE e.team_id = p.team_id END
  WHERE (p_user IS NULL OR up.user_id = p_user) AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
  UNION
  SELECT e.id, s.user_id, NULL
  FROM (
      SELECT ut.team_id, ut.user_id, NULL::uuid AS staff_id, ut.through_academy FROM public.user_teams ut
        WHERE ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff')
      UNION ALL
      SELECT ts.team_id, us.user_id, ts.id, false FROM public.team_staff ts JOIN public.user_staff us ON us.staff_id = ts.id
    ) s JOIN e ON e.team_id = s.team_id
  WHERE (p_user IS NULL OR s.user_id = p_user)
    AND ((NOT e.picked AND NOT s.through_academy) OR EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id
      AND (i.staff_id = s.staff_id OR (i.invitee_type = 'staff' AND i.user_id = s.user_id))));
$function$;
CREATE OR REPLACE FUNCTION public.get_consolidated_team_staff(p_team_id uuid)
 RETURNS TABLE(id uuid, name text, email text, role text, user_id uuid, is_linked boolean, source_type text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_runs boolean := auth.uid() IS NULL OR public.runs_team(p_team_id) OR public.coaches_academy_team(p_team_id);
BEGIN
  -- A family in the team sees who its staff are; email addresses are for the people who run it.
  IF NOT v_runs
    AND NOT EXISTS (SELECT 1 FROM user_teams x WHERE x.team_id = p_team_id AND x.user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM user_players x JOIN players y ON y.id = x.player_id WHERE y.team_id = p_team_id AND x.user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM teams x JOIN user_clubs y ON y.club_id = x.club_id WHERE x.id = p_team_id AND y.user_id = auth.uid())
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 
    ts.id,
    COALESCE(p.name, ts.name, 'Unknown User') as name,
    CASE WHEN v_runs THEN COALESCE(p.email, ts.email) END as email,
    ts.role,
    us.user_id,
    (us.user_id IS NOT NULL) as is_linked,
    'team_staff'::text as source_type
  FROM team_staff ts
  LEFT JOIN user_staff us ON us.staff_id = ts.id
  LEFT JOIN profiles p ON p.id = us.user_id
  WHERE ts.team_id = p_team_id

  UNION

  SELECT
    ut.id,
    COALESCE(p.name, CASE WHEN v_runs THEN p.email END, 'Unknown User') as name,
    CASE WHEN v_runs THEN p.email END,
    ut.role,
    ut.user_id,
    true as is_linked,
    'user_teams'::text as source_type
  FROM user_teams ut
  JOIN profiles p ON p.id = ut.user_id
  WHERE ut.team_id = p_team_id AND NOT ut.through_academy
    AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'coach', 'staff', 'helper', 'team_helper')
  
  ORDER BY name;
END;
$function$;
CREATE OR REPLACE FUNCTION public.remove_team_staff_member(p_team_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF NOT public.can_manage_team_staff(p_team_id) THEN
    RAISE EXCEPTION 'Only the team''s manager, its club''s admins or a global admin can change its staff' USING ERRCODE = '42501';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot remove yourself from the staff' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team_id AND ut.user_id = p_user_id AND ut.role = 'team_manager' AND NOT ut.through_academy)
     AND (SELECT count(*) FROM public.user_teams ut WHERE ut.team_id = p_team_id AND ut.role = 'team_manager' AND NOT ut.through_academy) <= 1
  THEN
    RAISE EXCEPTION 'A team keeps at least one manager' USING ERRCODE = '23514';
  END IF;

  DELETE FROM public.user_teams
  WHERE team_id = p_team_id AND user_id = p_user_id AND NOT through_academy
    AND role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'coach', 'staff', 'helper', 'team_helper');
  DELETE FROM public.user_staff us
  USING public.team_staff ts
  WHERE us.staff_id = ts.id AND ts.team_id = p_team_id AND us.user_id = p_user_id;
  DELETE FROM public.team_staff WHERE team_id = p_team_id AND user_id = p_user_id;
  UPDATE public.staff_requests
  SET status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid(), updated_at = now()
  WHERE team_id = p_team_id AND user_id = p_user_id;
END;
$function$;
-- Someone who already works in the academy can be given a team there without asking to join it first.
CREATE FUNCTION public.works_in_team_academy(p_user uuid, p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team AND (
    EXISTS (SELECT 1 FROM public.user_academies ua WHERE ua.academy_id = s.academy_id AND ua.user_id = p_user AND ua.role <> 'scout' AND (ua.ends_on IS NULL OR ua.ends_on >= current_date))
    OR EXISTS (SELECT 1 FROM public.user_teams ut JOIN public.academy_squads o ON o.team_id = ut.team_id WHERE o.academy_id = s.academy_id AND ut.user_id = p_user
      AND ut.role IN ('manager', 'team_manager', 'team_assistant_manager', 'team_coach', 'coach'))));
$$;
CREATE OR REPLACE FUNCTION public.set_team_staff_member(p_team_id uuid, p_user_id uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
     AND NOT public.works_in_team_academy(p_user_id, p_team_id)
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
$function$;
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
      AND NOT ut.through_academy AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach')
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

    -- Half of an academy squad is still in the academy.
    INSERT INTO academy_squads (team_id, academy_id) SELECT new_team_id, s.academy_id FROM academy_squads s WHERE s.team_id = p_source_team_id;
    UPDATE teams
    SET team_join_code = generate_team_join_code(v_name)
    WHERE id = new_team_id;

    RETURN new_team_id;
END;
$function$;

-- An academy's own list of its teams, and making a new one.
CREATE FUNCTION public.age_of_group(p_group text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path TO '' AS $$ SELECT substring(p_group FROM '\d{1,2}')::integer $$;
-- Who may know when an academy team plays: everyone who works with its players.
CREATE FUNCTION public.follows_academy_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT public.studies_academy_team(p_team) OR EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p_team
    AND public.has_academy_role(s.academy_id, s.team_id, ARRAY['physio', 'academy_welfare_officer', 'welfare_officer', 'education_officer', 'psychologist', 'nutritionist']));
$$;
CREATE FUNCTION public.academy_teams(p_academy uuid)
RETURNS TABLE(team_id uuid, team_name text, age_group text, game_format text, players integer, staff jsonb, next_event jsonb, runs boolean, manages boolean, join_code text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT t.id, t.name, t.age_group, t.game_format,
    (SELECT count(*)::integer FROM public.players p WHERE p.team_id = t.id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')),
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('userId', x.user_id, 'name', x.name, 'role', x.role) ORDER BY x.sort, x.name), '[]'::jsonb) FROM (
      SELECT DISTINCT ON (u.user_id) u.user_id, COALESCE(NULLIF(btrim(p.name), ''), p.email) AS name, u.role, array_position(ARRAY['team_manager', 'team_assistant_manager', 'team_coach'], u.role) AS sort
      FROM public.user_teams u JOIN public.profiles p ON p.id = u.user_id
      WHERE u.team_id = t.id AND NOT u.through_academy AND u.role IN ('team_manager', 'team_assistant_manager', 'team_coach')
      ORDER BY u.user_id, array_position(ARRAY['team_manager', 'team_assistant_manager', 'team_coach'], u.role)) x),
    (SELECT jsonb_build_object('id', e.id, 'title', e.title, 'opponent', e.opponent, 'type', e.event_type, 'date', e.date, 'startTime', to_char(e.start_time, 'HH24:MI'), 'home', e.is_home)
      FROM public.events e WHERE e.team_id = t.id AND e.date >= current_date AND e.event_type IN ('match', 'fixture', 'friendly', 'tournament', 'festival') ORDER BY e.date, e.start_time, e.id LIMIT 1),
    r.runs, public.can_manage_team_staff(t.id), CASE WHEN r.runs AND (t.team_join_code_expires_at IS NULL OR t.team_join_code_expires_at > now()) THEN t.team_join_code END
  FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id CROSS JOIN LATERAL (SELECT public.runs_team(t.id) AS runs) r
  WHERE s.academy_id = p_academy AND public.follows_academy_team(t.id)
  ORDER BY public.age_of_group(t.age_group) NULLS LAST, t.name, t.id;
$$;
CREATE FUNCTION public.create_academy_team(p_academy uuid, p_name text, p_age_group text, p_game_format text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE
  v_team uuid;
  v_code text;
  v_name text := btrim(COALESCE(p_name, ''));
  v_start integer := EXTRACT(year FROM current_date)::integer - CASE WHEN EXTRACT(month FROM current_date) < 7 THEN 1 ELSE 0 END;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_academy_head(p_academy) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;
  IF v_name = '' OR length(v_name) > 100 OR public.age_of_group(p_age_group) IS NULL OR length(p_age_group) > 20
     OR COALESCE(p_game_format, '') NOT IN ('3-a-side', '4-a-side', '5-a-side', '7-a-side', '9-a-side', '11-a-side') THEN
    RAISE EXCEPTION 'academy_team_details' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id WHERE s.academy_id = p_academy AND lower(btrim(t.name)) = lower(v_name)) THEN
    RAISE EXCEPTION 'academy_team_name_taken' USING ERRCODE = '23505';
  END IF;
  BEGIN v_code := public.generate_team_join_code(v_name); EXCEPTION WHEN OTHERS THEN v_code := NULL; END;
  INSERT INTO public.teams (name, age_group, game_format, season_start, season_end, club_id, subscription_type, team_join_code, team_join_code_expires_at)
  SELECT v_name, btrim(p_age_group), p_game_format, make_date(v_start, 8, 1), make_date(v_start + 1, 6, 30), a.club_id, 'free', v_code, CASE WHEN v_code IS NOT NULL THEN now() + interval '1 year' END
  FROM public.academies a WHERE a.id = p_academy RETURNING id INTO v_team;
  INSERT INTO public.academy_squads (team_id, academy_id) VALUES (v_team, p_academy);
  RETURN v_team;
END $$;

-- The club's people can tell its academy's teams from its other ones.
CREATE FUNCTION public.in_academy_club(p_academy uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academies a JOIN public.user_clubs uc ON uc.club_id = a.club_id WHERE a.id = p_academy AND uc.user_id = auth.uid());
$$;
CREATE POLICY academy_squads_club ON public.academy_squads FOR SELECT TO authenticated USING (public.in_academy_club(academy_id));

REVOKE ALL ON FUNCTION public.leads_team_academy(uuid, uuid), public.set_academy_places(uuid), public.keep_academy_places(), public.own_place_over_academy(), public.academy_place_after_own(),
  public.works_in_team_academy(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.in_academy_club(uuid), public.runs_team_as_administrator(uuid), public.sees_player_medical(uuid), public.follows_academy_team(uuid), public.academy_teams(uuid),
  public.create_academy_team(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.in_academy_club(uuid), public.runs_team_as_administrator(uuid), public.sees_player_medical(uuid), public.follows_academy_team(uuid), public.academy_teams(uuid),
  public.create_academy_team(uuid, text, text, text) TO authenticated, service_role;
