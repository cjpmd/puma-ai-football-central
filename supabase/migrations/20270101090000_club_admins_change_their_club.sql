-- A club's admins and chair can change its details. The older rule names roles that user_clubs doesn't hold, so nobody but a system admin could.
CREATE POLICY "Club admins can change their club" ON public.clubs FOR UPDATE TO authenticated
  USING (public.is_user_club_admin_secure(id, (SELECT auth.uid()))) WITH CHECK (public.is_user_club_admin_secure(id, (SELECT auth.uid())));
