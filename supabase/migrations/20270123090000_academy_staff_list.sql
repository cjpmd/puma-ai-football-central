-- Who works with each team, and everyone who works at an academy.
--
-- What is decided here, not on the screens:
--   * who works with a team is names and roles, for the people who run it, work with it or belong to its club. Families are not part of it;
--   * someone who only leads the academy isn't listed with every squad, and nor is a scout;
--   * the academy's staff list is for its own staff. Email and phone are for whoever leads it, and each person sees their own;
--   * scouts are listed only for whoever leads the academy, as before.

-- One line for each person and team, however many ways they are attached to it: the team's own staff, a staff record with no account, or an academy role that covers the squad.
CREATE FUNCTION public.team_people(p_teams uuid[])
RETURNS TABLE (team_id uuid, person uuid, person_name text, roles text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT t.id FROM public.teams t WHERE t.id = ANY (p_teams) AND auth.uid() IS NOT NULL
      AND (public.runs_team(t.id) OR public.follows_academy_team(t.id) OR EXISTS (SELECT 1 FROM public.user_clubs uc WHERE uc.club_id = t.club_id AND uc.user_id = auth.uid()))),
  found AS (
    SELECT ut.team_id, ut.user_id AS person, NULL::text AS record_name, ut.role FROM public.user_teams ut JOIN mine m ON m.id = ut.team_id
    WHERE NOT ut.through_academy AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff', 'helper', 'team_helper')
    UNION ALL
    SELECT ts.team_id, COALESCE(us.user_id, ts.user_id, ts.id), ts.name, ts.role FROM public.team_staff ts JOIN mine m ON m.id = ts.team_id LEFT JOIN public.user_staff us ON us.staff_id = ts.id
    UNION ALL
    SELECT s.team_id, ua.user_id, NULL, ua.role FROM public.academy_squads s JOIN mine m ON m.id = s.team_id JOIN public.user_academies ua ON ua.academy_id = s.academy_id
    WHERE ua.role NOT IN ('head_of_academy', 'academy_admin', 'scout') AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (ua.team_ids IS NULL OR s.team_id = ANY (ua.team_ids)))
  SELECT f.team_id, f.person, COALESCE(NULLIF(btrim(p.name), ''), max(NULLIF(btrim(f.record_name), '')), 'No name yet'), array_agg(DISTINCT f.role) FILTER (WHERE f.role IS NOT NULL)
  FROM found f LEFT JOIN public.profiles p ON p.id = f.person
  GROUP BY f.team_id, f.person, p.name ORDER BY 1, 3, 2;
$$;

-- Everyone who works here, once each, with what they do and for which squads.
CREATE FUNCTION public.academy_staff_list(p_academy uuid)
RETURNS TABLE (user_id uuid, person_name text, photo_url text, email text, phone text, roles jsonb, jobs jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH me AS (
    SELECT public.is_academy_head(p_academy) AS head, public.is_academy_head(p_academy) OR public.is_academy_member(p_academy, ARRAY['academy_coach', 'academy_staff', 'academy_welfare_officer', 'welfare_officer', 'physio', 'analyst',
      'nutritionist', 'education_officer', 'psychologist']) OR public.coaches_in_academy(p_academy) AS works),
  held AS (
    SELECT ua.user_id, ua.role, ua.team_ids, ua.ends_on FROM public.user_academies ua, me
    WHERE ua.academy_id = p_academy AND (ua.ends_on IS NULL OR ua.ends_on >= current_date) AND (ua.role <> 'scout' OR me.head)),
  job AS (
    SELECT ut.user_id, ut.role, t.id AS team_id, t.name FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id JOIN public.user_teams ut ON ut.team_id = t.id
    WHERE s.academy_id = p_academy AND NOT ut.through_academy AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff'))
  SELECT p.id, COALESCE(NULLIF(btrim(p.name), ''), CASE WHEN me.head THEN p.email END, 'No name yet'), p.avatar_url,
    CASE WHEN me.head OR p.id = auth.uid() THEN p.email END, CASE WHEN me.head OR p.id = auth.uid() THEN NULLIF(btrim(p.phone), '') END,
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('role', h.role, 'until', h.ends_on, 'squads', CASE WHEN h.team_ids IS NOT NULL THEN
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) ORDER BY t.name, t.id), '[]'::jsonb) FROM public.academy_squads s JOIN public.teams t ON t.id = s.team_id WHERE s.academy_id = p_academy AND t.id = ANY (h.team_ids)) END)
      ORDER BY h.role, h.ends_on), '[]'::jsonb) FROM held h WHERE h.user_id = p.id),
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('role', j.role, 'id', j.team_id, 'name', j.name) ORDER BY j.name, j.team_id, j.role), '[]'::jsonb) FROM job j WHERE j.user_id = p.id)
  FROM public.profiles p, me WHERE me.works AND (EXISTS (SELECT 1 FROM held h WHERE h.user_id = p.id) OR EXISTS (SELECT 1 FROM job j WHERE j.user_id = p.id))
  ORDER BY 2, 1;
$$;

REVOKE ALL ON FUNCTION public.team_people(uuid[]), public.academy_staff_list(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_people(uuid[]), public.academy_staff_list(uuid) TO authenticated, service_role;
