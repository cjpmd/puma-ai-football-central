-- Drill tags, and which drills carry them, were readable without signing in. Now: signed in, and only for drills the person can see.
DROP POLICY "Anyone can view drill tags" ON public.drill_tags;
CREATE POLICY "Signed-in people can view drill tags" ON public.drill_tags FOR SELECT TO authenticated USING ((SELECT auth.uid()) IS NOT NULL);
DROP POLICY "Users can view drill tag assignments" ON public.drill_tag_assignments;
CREATE POLICY "The tags of drills someone can see" ON public.drill_tag_assignments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.drills d WHERE d.id = drill_id));
REVOKE SELECT ON public.drill_tags, public.drill_tag_assignments FROM anon;
