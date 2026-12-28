-- Drill tags are one shared list of words. Nobody adds to it from the app, so adding is for a system administrator,
-- and reading is for people who have a drill library to use: someone in a team or a club.
CREATE FUNCTION public.uses_drill_library()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = auth.uid())
      OR EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.user_id = auth.uid())
      OR public.is_global_admin();
$$;
REVOKE ALL ON FUNCTION public.uses_drill_library() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.uses_drill_library() TO authenticated, service_role;

DROP POLICY "Signed-in people can view drill tags" ON public.drill_tags;
CREATE POLICY "People in a team or club can view drill tags" ON public.drill_tags FOR SELECT TO authenticated
  USING ((SELECT public.uses_drill_library()));

DROP POLICY "Authenticated users can create drill tags" ON public.drill_tags;
CREATE POLICY "System administrators add drill tags" ON public.drill_tags FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_global_admin()));

-- A logo is added by the person signed in, as their own file, so the rules for changing and removing it (owner only) always apply.
DROP POLICY "Authenticated users can upload logos" ON storage.objects;
CREATE POLICY "Logos are added as your own file" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'logos' AND owner_id = (SELECT auth.uid())::text);