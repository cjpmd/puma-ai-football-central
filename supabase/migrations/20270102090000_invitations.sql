-- Emailed invitations, from one place. Before, the page couldn't read an invitation and accepting one tried to join the team directly, which is refused.
--   * invite_person: only whoever may add that person makes an invitation, and it names one team, player or club;
--   * find_invitation: whoever holds the code (it is only in the email) sees what it opens, signed in or not;
--   * accept_invitation: the address it was sent to accepts it, once, within its week, while the inviter could still make it.
-- An invitation is never changed directly: its team or player could otherwise be swapped for someone else's.
ALTER TABLE public.user_invitations ADD COLUMN club_id uuid REFERENCES public.clubs(id) ON DELETE CASCADE;
ALTER TABLE public.user_invitations DROP CONSTRAINT user_invitations_role_check;
ALTER TABLE public.user_invitations ADD CONSTRAINT user_invitations_role_check CHECK (role IN ('staff', 'team_coach', 'team_assistant_manager', 'team_manager', 'parent', 'player', 'club_admin', 'club_chair', 'club_secretary'));
CREATE UNIQUE INDEX IF NOT EXISTS user_invitations_code ON public.user_invitations (invitation_code);
-- An unanswered invitation doesn't keep a team, player or staff entry from being removed.
ALTER TABLE public.user_invitations DROP CONSTRAINT user_invitations_team_id_fkey, DROP CONSTRAINT user_invitations_player_id_fkey, DROP CONSTRAINT user_invitations_staff_id_fkey,
  ADD CONSTRAINT user_invitations_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE CASCADE,
  ADD CONSTRAINT user_invitations_player_id_fkey FOREIGN KEY (player_id) REFERENCES public.players(id) ON DELETE CASCADE,
  ADD CONSTRAINT user_invitations_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES public.team_staff(id) ON DELETE CASCADE;

-- Who may invite: families, any of the team's staff; staff, those who can change its staff; club people, the club's admins and chair.
CREATE FUNCTION public.may_invite(p_user uuid, p_role text, p_team uuid, p_club uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_user IS NOT NULL AND (
    public.is_global_admin(p_user)
    OR (p_role LIKE 'club%' AND EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = p_club AND uc.user_id = p_user AND uc.role IN ('club_admin', 'club_chair')))
    OR (p_role NOT LIKE 'club%' AND (
      EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.team_id = p_team AND ut.user_id = p_user
        AND (ut.role IN ('team_manager', 'team_assistant_manager', 'manager', 'admin') OR (p_role IN ('parent', 'player') AND ut.role IN ('team_coach', 'assistant_manager', 'coach', 'assistant_coach', 'staff'))))
      OR EXISTS (SELECT 1 FROM public.teams t JOIN public.user_clubs uc ON uc.club_id = t.club_id WHERE t.id = p_team AND uc.user_id = p_user AND uc.role IN ('club_admin', 'club_chair')))));
$$;
REVOKE ALL ON FUNCTION public.may_invite(uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;

-- The same question about the person asking: the rules below need it, and it says nothing about anyone else.
CREATE FUNCTION public.i_may_invite(p_role text, p_team uuid, p_club uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.may_invite(auth.uid(), p_role, p_team, p_club) $$;
REVOKE ALL ON FUNCTION public.i_may_invite(text, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_may_invite(text, uuid, uuid) TO authenticated;

-- Reading by matching email is gone: sign-up doesn't prove an address, so it handed the code to anyone who typed it.
DROP POLICY "Invitee or inviter can read invitations" ON public.user_invitations;
DROP POLICY "Users can view invitations they sent" ON public.user_invitations;
DROP POLICY "Users can update their invitations" ON public.user_invitations;
DROP POLICY "Team staff can create invitations" ON public.user_invitations;
REVOKE ALL ON public.user_invitations FROM anon, authenticated;
GRANT SELECT, DELETE ON public.user_invitations TO authenticated;
CREATE POLICY "Whoever may invite reads the invitations" ON public.user_invitations FOR SELECT TO authenticated USING (public.i_may_invite(role, team_id, club_id));
CREATE POLICY "Whoever may invite cancels an open invitation" ON public.user_invitations FOR DELETE TO authenticated USING (status = 'pending' AND public.i_may_invite(role, team_id, club_id));

CREATE FUNCTION public.invite_person(p_role text, p_email text, p_name text, p_team uuid DEFAULT NULL, p_player uuid DEFAULT NULL, p_club uuid DEFAULT NULL)
RETURNS TABLE (id uuid, code text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
  v_role text := CASE p_role WHEN 'staff' THEN 'team_coach' ELSE p_role END;
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_name text := btrim(COALESCE(p_name, ''));
  v_team uuid := p_team;
  v_found uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501'; END IF;
  IF v_role NOT IN ('team_coach', 'team_assistant_manager', 'team_manager', 'parent', 'player', 'club_admin', 'club_chair', 'club_secretary') THEN RAISE EXCEPTION 'invite_role' USING ERRCODE = '22023'; END IF;
  IF v_email !~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$' OR length(v_email) > 254 THEN RAISE EXCEPTION 'invite_email' USING ERRCODE = '22023'; END IF;
  IF v_name = '' OR length(v_name) > 120 THEN RAISE EXCEPTION 'invite_name' USING ERRCODE = '22023'; END IF;
  IF v_role IN ('parent', 'player') THEN
    -- The player's own team, whatever was asked.
    SELECT p.team_id INTO v_team FROM public.players p WHERE p.id = p_player AND p.status = 'active';
    IF v_team IS NULL THEN RAISE EXCEPTION 'invite_player' USING ERRCODE = '22023'; END IF;
  END IF;
  IF (v_role LIKE 'club%' AND p_club IS NULL) OR (v_role NOT LIKE 'club%' AND v_team IS NULL) THEN RAISE EXCEPTION 'invite_role' USING ERRCODE = '22023'; END IF;
  IF NOT public.may_invite(auth.uid(), v_role, v_team, p_club) THEN RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501'; END IF;

  -- Asking again renews the one that is open, so an email already sent still works.
  SELECT i.id INTO v_found FROM public.user_invitations i
  WHERE i.status = 'pending' AND i.role = v_role AND lower(i.email) = v_email
    AND i.team_id IS NOT DISTINCT FROM (CASE WHEN v_role LIKE 'club%' THEN NULL ELSE v_team END)
    AND i.player_id IS NOT DISTINCT FROM (CASE WHEN v_role IN ('parent', 'player') THEN p_player END)
    AND i.club_id IS NOT DISTINCT FROM (CASE WHEN v_role LIKE 'club%' THEN p_club END)
  LIMIT 1 FOR UPDATE;
  IF v_found IS NULL THEN
    INSERT INTO public.user_invitations (email, name, role, team_id, player_id, club_id, invited_by)
    VALUES (v_email, v_name, v_role, CASE WHEN v_role LIKE 'club%' THEN NULL ELSE v_team END, CASE WHEN v_role IN ('parent', 'player') THEN p_player END, CASE WHEN v_role LIKE 'club%' THEN p_club END, auth.uid())
    RETURNING user_invitations.id INTO v_found;
  ELSE
    UPDATE public.user_invitations i SET name = v_name, invited_by = auth.uid(), expires_at = now() + interval '7 days', updated_at = now() WHERE i.id = v_found;
  END IF;
  RETURN QUERY SELECT i.id, i.invitation_code FROM public.user_invitations i WHERE i.id = v_found;
END;
$$;
REVOKE ALL ON FUNCTION public.invite_person(text, text, text, uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_person(text, text, text, uuid, uuid, uuid) TO authenticated;

-- state: open, used, expired or closed. Only an open one says anything more.
CREATE FUNCTION public.find_invitation(p_code text)
RETURNS TABLE (state text, role text, email text, name text, team_name text, club_name text, player_name text, name_display_option text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH found AS (
    SELECT i.*, CASE WHEN i.status = 'accepted' THEN 'used' WHEN i.expires_at < now() OR i.status = 'expired' THEN 'expired'
      WHEN NOT public.may_invite(i.invited_by, i.role, i.team_id, i.club_id) OR (i.player_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.id = i.player_id AND p.status = 'active')) THEN 'closed' ELSE 'open' END AS now_is
    FROM public.user_invitations i WHERE length(p_code) >= 8 AND i.invitation_code = btrim(p_code))
  SELECT f.now_is, o.role, o.email, o.name, t.name, c.name, p.name, t.name_display_option::text
  FROM found f LEFT JOIN found o ON o.now_is = 'open' LEFT JOIN public.teams t ON t.id = o.team_id LEFT JOIN public.clubs c ON c.id = COALESCE(o.club_id, t.club_id) LEFT JOIN public.players p ON p.id = o.player_id;
$$;
REVOKE ALL ON FUNCTION public.find_invitation(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_invitation(text) TO anon, authenticated;

CREATE FUNCTION public.accept_invitation(p_code text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_email text;
  v_name text;
  v_staff uuid;
  i public.user_invitations;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501'; END IF;
  SELECT * INTO i FROM public.user_invitations x WHERE length(p_code) >= 8 AND x.invitation_code = btrim(p_code) FOR UPDATE;
  IF i.id IS NULL THEN RAISE EXCEPTION 'invitation_unknown' USING ERRCODE = 'P0002'; END IF;
  -- Pressed twice, or the page opened again.
  IF i.status = 'accepted' AND i.accepted_by = v_user THEN RETURN; END IF;
  IF i.status = 'accepted' THEN RAISE EXCEPTION 'invitation_used' USING ERRCODE = '22023'; END IF;
  IF i.status <> 'pending' OR i.expires_at < now() THEN RAISE EXCEPTION 'invitation_expired' USING ERRCODE = '22023'; END IF;
  SELECT u.email, COALESCE(NULLIF(btrim(p.name), ''), i.name) INTO v_email, v_name FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE u.id = v_user;
  IF lower(COALESCE(v_email, '')) <> lower(i.email) THEN RAISE EXCEPTION 'other_email' USING ERRCODE = '42501'; END IF;
  IF NOT public.may_invite(i.invited_by, i.role, i.team_id, i.club_id)
     OR (i.player_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.players p WHERE p.id = i.player_id AND p.team_id = i.team_id AND p.status = 'active'))
     OR (i.role IN ('parent', 'player') AND i.player_id IS NULL) THEN
    RAISE EXCEPTION 'invitation_closed' USING ERRCODE = '42501';
  END IF;

  IF i.role LIKE 'club%' THEN
    INSERT INTO public.user_clubs (user_id, club_id, role) VALUES (v_user, i.club_id, i.role) ON CONFLICT (user_id, club_id, role) DO NOTHING;
    INSERT INTO public.club_officials (club_id, user_id, role, assigned_by) VALUES (i.club_id, v_user, replace(i.role, 'club_', ''), i.invited_by) ON CONFLICT (club_id, user_id, role) DO NOTHING;
  ELSIF i.role IN ('parent', 'player') THEN
    INSERT INTO public.user_players (user_id, player_id, relationship, created_by, creation_method)
    SELECT v_user, i.player_id, CASE i.role WHEN 'parent' THEN 'parent' ELSE 'self' END, i.invited_by, 'invitation'
    WHERE NOT EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = v_user AND up.player_id = i.player_id);
    INSERT INTO public.user_teams (user_id, team_id, role) VALUES (v_user, i.team_id, CASE i.role WHEN 'parent' THEN 'team_parent' ELSE 'team_player' END) ON CONFLICT (user_id, team_id, role) DO NOTHING;
    PERFORM public.add_my_profile_role(i.role);
  ELSIF NOT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = v_user AND ut.team_id = i.team_id AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach')) THEN
    -- Someone already on the staff keeps the role they have.
    INSERT INTO public.user_teams (user_id, team_id, role) VALUES (v_user, i.team_id, CASE i.role WHEN 'staff' THEN 'team_coach' ELSE i.role END) ON CONFLICT (user_id, team_id, role) DO NOTHING;
    SELECT ts.id INTO v_staff FROM public.team_staff ts WHERE ts.team_id = i.team_id AND (ts.user_id = v_user OR (ts.user_id IS NULL AND lower(btrim(ts.email)) = lower(i.email))) ORDER BY (ts.user_id IS NOT NULL) DESC LIMIT 1;
    IF v_staff IS NULL THEN
      INSERT INTO public.team_staff (team_id, user_id, name, email, role) VALUES (i.team_id, v_user, v_name, i.email, CASE i.role WHEN 'team_manager' THEN 'manager' WHEN 'team_assistant_manager' THEN 'assistant_manager' ELSE 'coach' END)
      ON CONFLICT DO NOTHING RETURNING team_staff.id INTO v_staff;
    ELSE
      UPDATE public.team_staff SET user_id = v_user, updated_at = now() WHERE id = v_staff;
    END IF;
    IF v_staff IS NOT NULL THEN INSERT INTO public.user_staff (user_id, staff_id, relationship) VALUES (v_user, v_staff, 'self') ON CONFLICT (user_id, staff_id) DO NOTHING; END IF;
    UPDATE public.staff_requests SET status = 'approved', reviewed_at = now(), reviewed_by = i.invited_by, updated_at = now() WHERE team_id = i.team_id AND user_id = v_user AND status = 'pending';
    PERFORM public.add_my_profile_role(CASE i.role WHEN 'team_manager' THEN 'team_manager' ELSE 'coach' END);
  END IF;
  UPDATE public.user_invitations SET status = 'accepted', accepted_by = v_user, accepted_at = now(), updated_at = now() WHERE id = i.id;
END;
$$;
REVOKE ALL ON FUNCTION public.accept_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_invitation(text) TO authenticated;

-- Ten an hour stopped a coach halfway through a squad. Only saved invitations can be emailed now, so more is safe.
UPDATE public.rate_limiting_config SET max_attempts = 60 WHERE action_type = 'invitation_send';
