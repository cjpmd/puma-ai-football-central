-- Who can reach a player's record. Until now anyone signed in could name themselves any player's parent, join any team as
-- a player or any club as a member, and a linked person could change every field of the record. From here on:
--   * a link to a player, a team or a club comes from a valid code (join_team_with_code) or from the people who run it
--   * medical notes and joining codes are kept apart from the record that the whole squad's families can read
--   * a family changes the player's card, photo and kit sizes, and the rest is the staff's

-- ---------------------------------------------------------------------------
-- 1. The people who run a team
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.runs_team(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.is_global_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = auth.uid()
      AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'admin'))
    OR EXISTS (SELECT 1 FROM public.teams t JOIN public.user_clubs uc ON uc.club_id = t.club_id
      WHERE t.id = p_team AND uc.user_id = auth.uid() AND uc.role IN ('club_admin', 'club_chair'));
$$;
CREATE FUNCTION public.runs_player_team(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.runs_team(p.team_id));
$$;
REVOKE ALL ON FUNCTION public.runs_team(uuid), public.runs_player_team(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.runs_team(uuid), public.runs_player_team(uuid) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Medical notes and codes, apart from the record
-- ---------------------------------------------------------------------------
-- The keys are checked at the end of the transaction, because a new player's notes and codes are put here just before the player is.
CREATE TABLE public.player_medical (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  conditions text,
  treatment text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.player_codes (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  linking_code text UNIQUE,
  parent_linking_code text UNIQUE,
  parent_linking_code_expires_at timestamptz
);
INSERT INTO public.player_medical (player_id, conditions, treatment)
SELECT id, NULLIF(btrim(medical_conditions), ''), NULLIF(btrim(medical_treatment), '') FROM public.players
WHERE NULLIF(btrim(medical_conditions), '') IS NOT NULL OR NULLIF(btrim(medical_treatment), '') IS NOT NULL;
INSERT INTO public.player_codes (player_id, linking_code, parent_linking_code, parent_linking_code_expires_at)
SELECT id, linking_code, parent_linking_code, parent_linking_code_expires_at FROM public.players
WHERE linking_code IS NOT NULL OR parent_linking_code IS NOT NULL;
UPDATE public.players SET medical_conditions = NULL, medical_treatment = NULL, linking_code = NULL, parent_linking_code = NULL, parent_linking_code_expires_at = NULL
WHERE COALESCE(medical_conditions, medical_treatment, linking_code, parent_linking_code) IS NOT NULL OR parent_linking_code_expires_at IS NOT NULL;
SET CONSTRAINTS ALL IMMEDIATE;

ALTER TABLE public.player_medical ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_medical, public.player_codes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.player_medical, public.player_codes TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_medical TO authenticated;
GRANT SELECT ON public.player_codes TO authenticated;
-- The staff, the player, and their family. Notes are written by the staff or by whoever answers for the player.
CREATE POLICY "player_medical_read" ON public.player_medical FOR SELECT TO authenticated USING (public.runs_player_team(player_id) OR public.is_linked_to_player(auth.uid(), player_id));
CREATE POLICY "player_medical_write" ON public.player_medical FOR ALL TO authenticated
  USING (public.runs_player_team(player_id) OR public.answers_for_player(player_id)) WITH CHECK (public.runs_player_team(player_id) OR public.answers_for_player(player_id));
CREATE POLICY "player_codes_read" ON public.player_codes FOR SELECT TO authenticated USING (public.runs_player_team(player_id));

-- The old columns still take a new code or note, and pass it on: nothing stays in the shared record.
CREATE FUNCTION public.move_player_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NULLIF(btrim(NEW.medical_conditions), '') IS NOT NULL OR NULLIF(btrim(NEW.medical_treatment), '') IS NOT NULL THEN
    INSERT INTO public.player_medical AS m (player_id, conditions, treatment)
    VALUES (NEW.id, NULLIF(btrim(NEW.medical_conditions), ''), NULLIF(btrim(NEW.medical_treatment), ''))
    ON CONFLICT (player_id) DO UPDATE SET conditions = COALESCE(EXCLUDED.conditions, m.conditions), treatment = COALESCE(EXCLUDED.treatment, m.treatment), updated_at = now()
    WHERE TG_OP = 'UPDATE';
  END IF;
  IF NEW.linking_code IS NOT NULL OR NEW.parent_linking_code IS NOT NULL THEN
    INSERT INTO public.player_codes AS c (player_id, linking_code, parent_linking_code, parent_linking_code_expires_at)
    VALUES (NEW.id, NEW.linking_code, NEW.parent_linking_code, CASE WHEN NEW.parent_linking_code IS NOT NULL THEN NEW.parent_linking_code_expires_at END)
    ON CONFLICT (player_id) DO UPDATE SET linking_code = COALESCE(EXCLUDED.linking_code, c.linking_code),
      parent_linking_code = COALESCE(EXCLUDED.parent_linking_code, c.parent_linking_code),
      parent_linking_code_expires_at = CASE WHEN EXCLUDED.parent_linking_code IS NULL THEN c.parent_linking_code_expires_at ELSE EXCLUDED.parent_linking_code_expires_at END
    WHERE TG_OP = 'UPDATE';
  END IF;
  NEW.medical_conditions := NULL;
  NEW.medical_treatment := NULL;
  NEW.linking_code := NULL;
  NEW.parent_linking_code := NULL;
  NEW.parent_linking_code_expires_at := NULL;
  RETURN NEW;
END;
$$;

-- What a family changes on the record itself. Runs as whoever makes the change, so the database's own functions are not held to it.
CREATE FUNCTION public.guard_player_record()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_family constant text[] := ARRAY['card_design_id', 'fun_stats', 'play_style', 'photo_url', 'kit_sizes', 'updated_at'];
BEGIN
  IF current_user IN ('anon', 'authenticated') AND (to_jsonb(NEW) - v_family) IS DISTINCT FROM (to_jsonb(OLD) - v_family) AND NOT public.runs_team(OLD.team_id) THEN
    RAISE EXCEPTION 'Only the team''s staff can change this' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.move_player_private(), public.guard_player_record() FROM PUBLIC, anon, authenticated;
-- By name: the guard looks first, while a code or note is still in the change.
CREATE TRIGGER a_guard_player_record BEFORE UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.guard_player_record();
CREATE TRIGGER b_move_player_private BEFORE INSERT OR UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.move_player_private();

-- ---------------------------------------------------------------------------
-- 3. Codes, read from their new place, and only for someone signed in
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_parent_linking_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_code text;
BEGIN
  LOOP
    -- 2 letters and 6 numbers
    v_code := chr(65 + floor(random() * 26)::integer) || chr(65 + floor(random() * 26)::integer) || lpad(floor(random() * 1000000)::text, 6, '0');
    IF NOT EXISTS (SELECT 1 FROM public.player_codes c WHERE c.parent_linking_code = v_code) THEN
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$;
CREATE OR REPLACE FUNCTION public.verify_parent_linking_code(code text)
RETURNS TABLE(player_id uuid, player_name text, team_id uuid, team_name text, squad_number integer, photo_url text, is_expired boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, p.team_id, t.name, p.squad_number, p.photo_url, (c.parent_linking_code_expires_at IS NOT NULL AND c.parent_linking_code_expires_at < now())
  FROM public.player_codes c JOIN public.players p ON p.id = c.player_id JOIN public.teams t ON t.id = p.team_id
  WHERE upper(c.parent_linking_code) = upper(btrim($1)) AND p.status = 'active';
$$;
CREATE OR REPLACE FUNCTION public.verify_player_linking_code(code text)
RETURNS TABLE(player_id uuid, player_name text, team_id uuid, team_name text, squad_number integer, photo_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, p.team_id, t.name, p.squad_number, p.photo_url
  FROM public.player_codes c JOIN public.players p ON p.id = c.player_id JOIN public.teams t ON t.id = p.team_id
  WHERE upper(c.linking_code) = upper(btrim($1)) AND p.status = 'active';
$$;
REVOKE ALL ON FUNCTION public.generate_parent_linking_code(), public.verify_parent_linking_code(text), public.verify_player_linking_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_parent_linking_code(), public.verify_parent_linking_code(text), public.verify_player_linking_code(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.join_team_with_code(p_as text, p_code text, p_team_code text DEFAULT NULL::text)
 RETURNS TABLE(team_id uuid, team_name text, player_id uuid, player_name text, pending boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    SELECT p.id, p.name, c.parent_linking_code_expires_at, t.id, t.name INTO v_player, v_player_name, v_expires, v_team, v_team_name
    FROM public.player_codes c JOIN public.players p ON p.id = c.player_id JOIN public.teams t ON t.id = p.team_id
    WHERE upper(c.parent_linking_code) = v_code AND p.status = 'active' LIMIT 1;
  ELSE
    SELECT p.id, p.name, t.id, t.name INTO v_player, v_player_name, v_team, v_team_name
    FROM public.player_codes c JOIN public.players p ON p.id = c.player_id JOIN public.teams t ON t.id = p.team_id
    WHERE upper(c.linking_code) = v_code AND p.status = 'active' LIMIT 1;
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
$function$;

-- ---------------------------------------------------------------------------
-- 4. Links come from a code or from the people in charge
-- ---------------------------------------------------------------------------
DROP POLICY "Users can create their own player links" ON public.user_players;
DROP POLICY "Users can update their own player links" ON public.user_players;
DROP POLICY "Users can self-join as basic player" ON public.user_teams;
ALTER POLICY "user_clubs_insert" ON public.user_clubs WITH CHECK (public.is_global_admin(auth.uid()) OR public.is_user_club_admin(club_id, auth.uid()));
DROP POLICY "Users can manage their own staff links" ON public.user_staff;
DROP POLICY "Users can view their own staff relationships" ON public.user_staff;
CREATE POLICY "Users can remove their own staff links" ON public.user_staff FOR DELETE TO authenticated USING (user_id = auth.uid());
-- A club's code gives away the club, so its admins hand it out themselves.
DROP POLICY "Anyone can view active club join codes for joining" ON public.club_join_codes;

-- ---------------------------------------------------------------------------
-- 5. Invitations: only from the people who run the team, changed only by whoever sent them
-- ---------------------------------------------------------------------------
DROP POLICY "Allow authenticated users to create invitations" ON public.user_invitations;
DROP POLICY "Users can create invitations" ON public.user_invitations;
DROP POLICY "Allow authenticated users to update invitations" ON public.user_invitations;
CREATE POLICY "Team staff can create invitations" ON public.user_invitations FOR INSERT TO authenticated WITH CHECK (
  invited_by = auth.uid() AND (public.is_global_admin(auth.uid()) OR (
    (team_id IS NOT NULL OR player_id IS NOT NULL)
    AND (team_id IS NULL OR public.runs_team(team_id))
    AND (player_id IS NULL OR public.runs_player_team(player_id)))));

-- ---------------------------------------------------------------------------
-- 6. Drill files: each person's own folder, seen by whoever can see the drill
-- ---------------------------------------------------------------------------
-- Files are kept as drills/<who added it>/<file>. The old rules looked for the folder in the drill's own name, so they matched nothing.
DROP POLICY "Users can view drill media they have access to" ON storage.objects;
DROP POLICY "Drill creators can upload media" ON storage.objects;
DROP POLICY "Drill creators can update their media" ON storage.objects;
DROP POLICY "Drill creators can delete their media" ON storage.objects;
CREATE POLICY "Drill files are added to your own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'drill-media' AND (storage.foldername(name))[1] = 'drills' AND (storage.foldername(name))[2] = auth.uid()::text);
CREATE POLICY "Drill files are removed by whoever added them" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'drill-media' AND (storage.foldername(name))[1] = 'drills' AND (storage.foldername(name))[2] = auth.uid()::text);
CREATE POLICY "Drill files are seen by whoever sees the drill" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'drill-media' AND ((storage.foldername(name))[2] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.drill_media m WHERE right(replace(m.file_url, '%20', ' '), length(objects.name) + 1) = '/' || objects.name)));
