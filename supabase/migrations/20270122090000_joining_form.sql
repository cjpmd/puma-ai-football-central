-- One form for a family when a player joins an academy squad: who to call, health and food, permissions, kit sizes and anything to agree to. Checked again each season.
--
-- What is decided here, not on the screens:
--   * an adult who answers for the player fills it in, and nobody under 18 is asked for it or shown what a parent wrote;
--   * who to call, health and food are read only by staff who look after that squad. Not club, academy or system administrators, scouts or analysts;
--   * everyone else running the squad sees which parts are missing, and never what was answered;
--   * from now on the same goes for a player's medical notes wherever they are read;
--   * off until the academy's signed data protection assessment covers it, and deleted 28 days after a player leaves.

ALTER TABLE public.academies ADD COLUMN joining_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.academies DROP CONSTRAINT IF EXISTS academies_assessment_first;
ALTER TABLE public.academies ADD CONSTRAINT academies_assessment_first
  CHECK (NOT (growth_enabled OR concerns_enabled OR recovery_enabled OR checkins_enabled OR ai_drafts_enabled OR practice_enabled OR school_enabled OR mind_enabled OR early_years_enabled OR availability_enabled OR joining_enabled)
    OR (dpia_signed_on IS NOT NULL AND btrim(COALESCE(dpia_signed_by, '')) <> ''));

-- Photos are their own question: "outside" is about clips, and only says the club may ask.
ALTER TABLE public.player_permissions DROP CONSTRAINT IF EXISTS player_permissions_kind_check;
ALTER TABLE public.player_permissions ADD CONSTRAINT player_permissions_kind_check CHECK (kind IN ('filming', 'tracker', 'outside', 'photos'));

-- ---------------------------------------------------------------------------
-- 1. What a family tells the academy. Conditions and treatment stay in player_medical, and yes or no answers in player_permissions.
-- ---------------------------------------------------------------------------
CREATE TABLE public.player_joining (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  details_at timestamptz,
  details_wrong text CHECK (length(details_wrong) <= 500),
  contacts_at timestamptz,
  contact_one_name text CHECK (length(contact_one_name) <= 120),
  contact_one_who text CHECK (length(contact_one_who) <= 60),
  contact_one_phone text CHECK (length(contact_one_phone) <= 40),
  contact_two_name text CHECK (length(contact_two_name) <= 120),
  contact_two_who text CHECK (length(contact_two_who) <= 60),
  contact_two_phone text CHECK (length(contact_two_phone) <= 40),
  health_at timestamptz,
  dietary text CHECK (length(dietary) <= 1000),
  treatment_ok boolean,
  kit_at timestamptz,
  reminded_at timestamptz,
  updated_by_name text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.player_joining ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.player_joining FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.player_joining TO service_role;
COMMENT ON TABLE public.player_joining IS 'Read and written only through my_joining, save_joining, academy_joining and player_joining_card.';

-- Looking after the squad, rather than running it, is the reason to read a child's health.
CREATE OR REPLACE FUNCTION public.sees_player_medical(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p WHERE p.id = p_player AND public.cares_on_team_trips(p.team_id));
$$;

-- ---------------------------------------------------------------------------
-- 2. Where each part stands
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.joining_academy(p_player uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.id FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academies a ON a.id = s.academy_id
  WHERE p.id = p_player AND a.joining_enabled AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive') LIMIT 1;
$$;
-- A parent or carer until the player is 18, then the player alone.
CREATE FUNCTION public.answers_joining(p_player uuid, p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_players up JOIN public.players p ON p.id = up.player_id WHERE up.user_id = p_user AND up.player_id = p_player
    AND (up.relationship IS NOT DISTINCT FROM 'self') = COALESCE(p.date_of_birth <= (current_date - interval '18 years')::date, false));
$$;
-- The day answers from before are asked about again: the season's first day, less two months so that someone who joins in May isn't asked twice.
CREATE FUNCTION public.joining_asked_from(p_player uuid)
RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH first AS (
    SELECT replace(COALESCE(r.new_year_on, to_char(t.season_start, 'MM-DD'), '07-01'), '02-29', '02-28') AS md, EXTRACT(year FROM current_date)::integer AS y
    FROM public.players p JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.academy_squads s ON s.team_id = t.id LEFT JOIN public.academies a ON a.id = s.academy_id
    LEFT JOIN public.academy_rulebooks r ON r.framework = a.framework WHERE p.id = p_player LIMIT 1)
  SELECT CASE WHEN (y || '-' || md)::date <= current_date THEN (y || '-' || md)::date ELSE ((y - 1) || '-' || md)::date END - 60 FROM first;
$$;
CREATE FUNCTION public.joining_permissions(p_player uuid)
RETURNS TABLE (n integer, kind text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT k.n, k.kind FROM public.players p JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.club_media m ON m.club_id = t.club_id
  CROSS JOIN (VALUES (1, 'photos'), (2, 'filming'), (3, 'outside'), (4, 'tracker')) k(n, kind)
  WHERE p.id = p_player AND CASE k.kind WHEN 'photos' THEN true WHEN 'tracker' THEN COALESCE(m.numbers_on, false) ELSE COALESCE(m.video_on, false) END;
$$;
-- What the academy has asked families of this squad to agree to, and whether anyone in this family has.
CREATE FUNCTION public.joining_documents(p_player uuid)
RETURNS TABLE (notice_id uuid, agreed boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT n.id, EXISTS (SELECT 1 FROM public.user_players up JOIN public.academy_notice_reads r ON r.user_id = up.user_id AND r.notice_id = n.id
    WHERE up.player_id = p.id AND r.agreed_at IS NOT NULL AND public.answers_joining(p.id, up.user_id))
  FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id JOIN public.academy_notices n ON n.academy_id = s.academy_id
  WHERE p.id = p_player AND n.agree AND n.taken_down_at IS NULL AND n.audience <> 'staff'
    AND (n.whole_academy OR EXISTS (SELECT 1 FROM public.academy_notice_squads x WHERE x.notice_id = n.id AND x.team_id = p.team_id));
$$;
-- 'todo', 'check' (answered, but not this season) or 'done'. A part that doesn't apply isn't listed.
CREATE FUNCTION public.joining_parts(p_player uuid)
RETURNS TABLE (n integer, part text, state text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH f AS (SELECT public.joining_asked_from(p_player) AS day), j AS (SELECT * FROM (SELECT 1) one LEFT JOIN public.player_joining x ON x.player_id = p_player)
  SELECT q.n, q.part, CASE WHEN q.at IS NULL THEN 'todo' WHEN q.at::date < f.day THEN 'check' ELSE 'done' END
  FROM f, j CROSS JOIN LATERAL (VALUES (1, 'details', j.details_at, true), (2, 'contacts', j.contacts_at, true), (3, 'health', j.health_at, true),
    (5, 'kit', j.kit_at, EXISTS (SELECT 1 FROM public.players p JOIN public.team_kit_items k ON k.team_id = p.team_id WHERE p.id = p_player))) q(n, part, at, wanted)
  WHERE q.wanted
  UNION ALL SELECT 4, 'permission', CASE WHEN bool_or(public.permission_state(p_player, k.kind) = 'waiting') THEN 'todo' ELSE 'done' END FROM public.joining_permissions(p_player) k
  UNION ALL SELECT 6, 'documents', CASE WHEN bool_and(d.agreed) THEN 'done' ELSE 'todo' END FROM public.joining_documents(p_player) d HAVING count(*) > 0;
$$;

-- ---------------------------------------------------------------------------
-- 3. The family
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.my_joining()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('player', p.id, 'name', p.name, 'teamId', t.id, 'team', t.name, 'academy', a.name, 'self', me.self, 'mayAnswer', me.may,
    'parts', (SELECT jsonb_agg(jsonb_build_object('part', x.part, 'state', x.state) ORDER BY x.n) FROM public.joining_parts(p.id) x),
    'answers', CASE WHEN me.may THEN jsonb_build_object(
      'born', p.date_of_birth, 'wrong', j.details_wrong,
      'oneName', j.contact_one_name, 'oneWho', j.contact_one_who, 'onePhone', j.contact_one_phone, 'twoName', j.contact_two_name, 'twoWho', j.contact_two_who, 'twoPhone', j.contact_two_phone,
      'conditions', m.conditions, 'treatment', m.treatment, 'dietary', j.dietary, 'treatmentOk', j.treatment_ok,
      -- The caller's own account, to start the first contact from.
      'myName', (SELECT NULLIF(btrim(u.name), '') FROM public.profiles u WHERE u.id = auth.uid()), 'myPhone', (SELECT NULLIF(btrim(u.phone), '') FROM public.profiles u WHERE u.id = auth.uid()),
      'permissions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', k.kind, 'state', public.permission_state(p.id, k.kind), 'mine', y.agrees) ORDER BY k.n), '[]'::jsonb)
        FROM public.joining_permissions(p.id) k LEFT JOIN public.player_permissions y ON y.player_id = p.id AND y.kind = k.kind AND y.user_id = auth.uid()),
      'kit', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', k.name, 'sizes', k.sizes, 'size', p.kit_sizes->>k.name) ORDER BY k.name), '[]'::jsonb)
        FROM (SELECT DISTINCT ON (i.name) i.name, CASE WHEN jsonb_typeof(to_jsonb(i.available_sizes)) = 'array' THEN to_jsonb(i.available_sizes) ELSE '[]'::jsonb END AS sizes FROM public.team_kit_items i WHERE i.team_id = p.team_id ORDER BY i.name, i.id) k),
      'documents', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'link', n.link, 'agreed', d.agreed) ORDER BY n.sent_at DESC, n.id), '[]'::jsonb)
        FROM public.joining_documents(p.id) d JOIN public.academy_notices n ON n.id = d.notice_id)) END
  ) ORDER BY p.name, p.id), '[]'::jsonb)
  FROM (SELECT up.player_id, bool_and(up.relationship = 'self') AS self, public.answers_joining(up.player_id, auth.uid()) AS may FROM public.user_players up WHERE up.user_id = auth.uid() GROUP BY up.player_id) me
  JOIN public.players p ON p.id = me.player_id JOIN public.teams t ON t.id = p.team_id JOIN public.academies a ON a.id = public.joining_academy(p.id)
  LEFT JOIN public.player_joining j ON j.player_id = p.id LEFT JOIN public.player_medical m ON m.player_id = p.id;
$$;

-- One part at a time, so what has been filled in is kept. 'same' says nothing has changed since last season.
CREATE FUNCTION public.save_joining(p_player uuid, p_part text, p_answers jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ok boolean := (p_answers->>'treatmentOk')::boolean;
  v_one text := NULLIF(btrim(p_answers->>'oneName'), '');
  v_phone text := NULLIF(btrim(p_answers->>'onePhone'), '');
  v_two text := NULLIF(btrim(p_answers->>'twoName'), '');
  v_two_phone text := NULLIF(btrim(p_answers->>'twoPhone'), '');
  v_conditions text := NULLIF(btrim(p_answers->>'conditions'), '');
  v_treatment text := NULLIF(btrim(p_answers->>'treatment'), '');
BEGIN
  IF NOT public.answers_joining(p_player, auth.uid()) OR public.joining_academy(p_player) IS NULL THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.player_joining (player_id) VALUES (p_player) ON CONFLICT (player_id) DO NOTHING;
  IF p_part = 'details' THEN
    UPDATE public.player_joining SET details_at = now(), details_wrong = NULLIF(btrim(p_answers->>'wrong'), '') WHERE player_id = p_player;
  ELSIF p_part = 'contacts' THEN
    -- A name without a number, or the other way round, is no use in an emergency.
    IF v_one IS NULL OR v_phone IS NULL OR (v_two IS NULL) <> (v_two_phone IS NULL) THEN
      RAISE EXCEPTION 'joining_contact' USING ERRCODE = '22023';
    END IF;
    IF length(regexp_replace(v_phone, '\D', '', 'g')) < 7 OR length(regexp_replace(COALESCE(v_two_phone, '0000000'), '\D', '', 'g')) < 7 THEN
      RAISE EXCEPTION 'joining_phone' USING ERRCODE = '22023';
    END IF;
    UPDATE public.player_joining SET contacts_at = now(), contact_one_name = v_one, contact_one_who = NULLIF(btrim(p_answers->>'oneWho'), ''), contact_one_phone = v_phone,
      contact_two_name = v_two, contact_two_who = CASE WHEN v_two IS NOT NULL THEN NULLIF(btrim(p_answers->>'twoWho'), '') END, contact_two_phone = v_two_phone WHERE player_id = p_player;
  ELSIF p_part = 'health' THEN
    -- Saying "nothing" is an answer. Leaving it empty isn't.
    IF v_ok IS NULL OR (v_conditions IS NULL AND v_treatment IS NULL) <> COALESCE((p_answers->>'nothing')::boolean, false) THEN
      RAISE EXCEPTION 'joining_health' USING ERRCODE = '22023';
    END IF;
    IF length(COALESCE(v_conditions, '')) > 2000 OR length(COALESCE(v_treatment, '')) > 2000 THEN
      RAISE EXCEPTION 'too_long' USING ERRCODE = '22023';
    END IF;
    UPDATE public.player_joining SET health_at = now(), dietary = NULLIF(btrim(p_answers->>'dietary'), ''), treatment_ok = v_ok WHERE player_id = p_player;
    INSERT INTO public.player_medical (player_id, conditions, treatment, updated_at) VALUES (p_player, v_conditions, v_treatment, now())
    ON CONFLICT (player_id) DO UPDATE SET conditions = EXCLUDED.conditions, treatment = EXCLUDED.treatment, updated_at = now();
  ELSIF p_part = 'kit' THEN
    UPDATE public.players p SET kit_sizes = COALESCE(p.kit_sizes, '{}'::jsonb) || COALESCE((SELECT jsonb_object_agg(k.name, left(btrim(p_answers->>k.name), 40))
      FROM (SELECT DISTINCT i.name FROM public.team_kit_items i WHERE i.team_id = p.team_id) k WHERE NULLIF(btrim(p_answers->>k.name), '') IS NOT NULL), '{}'::jsonb) WHERE p.id = p_player;
    UPDATE public.player_joining SET kit_at = now() WHERE player_id = p_player;
  ELSIF p_part = 'same' THEN
    UPDATE public.player_joining SET details_at = CASE WHEN details_at IS NOT NULL THEN now() END, contacts_at = CASE WHEN contacts_at IS NOT NULL THEN now() END,
      health_at = CASE WHEN health_at IS NOT NULL THEN now() END, kit_at = CASE WHEN kit_at IS NOT NULL THEN now() END WHERE player_id = p_player;
  ELSE
    RAISE EXCEPTION 'joining_part' USING ERRCODE = '22023';
  END IF;
  UPDATE public.player_joining SET updated_at = now(), updated_by_name = public.my_name() WHERE player_id = p_player;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Staff
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.follows_joining(p_team uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.academy_squads s JOIN public.academies a ON a.id = s.academy_id WHERE s.team_id = p_team AND a.joining_enabled AND (public.leads_academy(a.id) OR public.cares_on_team_trips(p_team)));
$$;
-- Who has finished and what is missing. Never an answer, apart from a mistake in the name or birthday that staff have to put right.
CREATE FUNCTION public.academy_joining(p_academy uuid)
RETURNS TABLE (player_id uuid, player_name text, team_id uuid, team_name text, linked boolean, missing text[], to_check text[], wrong text, reminded_at timestamptz, may_open boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, p.name, t.id, t.name,
    -- Somebody who can answer, not only the player.
    EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p.id AND public.answers_joining(p.id, up.user_id)),
    x.missing, x.to_check, j.details_wrong, j.reminded_at, s.cares
  FROM (SELECT q.team_id, public.cares_on_team_trips(q.team_id) AS cares FROM public.academy_squads q WHERE q.academy_id = p_academy AND public.follows_joining(q.team_id)) s
  JOIN public.teams t ON t.id = s.team_id JOIN public.players p ON p.team_id = t.id AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
  LEFT JOIN public.player_joining j ON j.player_id = p.id
  CROSS JOIN LATERAL (SELECT COALESCE(array_agg(y.part ORDER BY y.n) FILTER (WHERE y.state = 'todo'), '{}') AS missing, COALESCE(array_agg(y.part ORDER BY y.n) FILTER (WHERE y.state = 'check'), '{}') AS to_check FROM public.joining_parts(p.id) y) x
  ORDER BY t.name, p.name, p.id;
$$;
-- One player's answers, for staff who look after them.
CREATE FUNCTION public.player_joining_card(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.joining_academy(p_player) IS NULL OR NOT public.sees_player_medical(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT jsonb_build_object('player', p.id, 'contactsAt', j.contacts_at, 'oneName', j.contact_one_name, 'oneWho', j.contact_one_who, 'onePhone', j.contact_one_phone,
      'twoName', j.contact_two_name, 'twoWho', j.contact_two_who, 'twoPhone', j.contact_two_phone,
      'healthAt', j.health_at, 'conditions', m.conditions, 'treatment', m.treatment, 'dietary', j.dietary, 'treatmentOk', j.treatment_ok,
      'permissions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', k.kind, 'state', public.permission_state(p.id, k.kind)) ORDER BY k.n), '[]'::jsonb) FROM public.joining_permissions(p.id) k),
      'adults', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', COALESCE(NULLIF(btrim(u.name), ''), 'No name given'), 'email', u.email, 'phone', NULLIF(btrim(u.phone), '')) ORDER BY u.name, u.id), '[]'::jsonb)
        FROM (SELECT DISTINCT up.user_id FROM public.user_players up WHERE up.player_id = p.id AND up.relationship IS DISTINCT FROM 'self') f JOIN public.profiles u ON u.id = f.user_id))
    FROM public.players p LEFT JOIN public.player_joining j ON j.player_id = p.id LEFT JOIN public.player_medical m ON m.player_id = p.id WHERE p.id = p_player);
END;
$$;
CREATE FUNCTION public.joining_put_right(p_player uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.follows_joining((SELECT p.team_id FROM public.players p WHERE p.id = p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  UPDATE public.player_joining SET details_wrong = NULL WHERE player_id = p_player;
END;
$$;
-- The alert function asks these two: the first as the person pressing the button, the second as itself. Nobody is reminded twice in a day.
CREATE FUNCTION public.joining_alert_people(p_team uuid)
RETURNS TABLE (user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT DISTINCT up.user_id FROM public.players p JOIN public.user_players up ON up.player_id = p.id LEFT JOIN public.player_joining j ON j.player_id = p.id
  WHERE p.team_id = p_team AND public.joining_academy(p.id) IS NOT NULL AND public.answers_joining(p.id, up.user_id)
    AND (j.reminded_at IS NULL OR j.reminded_at < now() - interval '20 hours') AND EXISTS (SELECT 1 FROM public.joining_parts(p.id) x WHERE x.state <> 'done');
$$;
-- Once an alert has really gone.
CREATE FUNCTION public.joining_reminded(p_team uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.follows_joining(p_team) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.player_joining AS j (player_id, reminded_at)
  SELECT p.id, now() FROM public.players p WHERE p.team_id = p_team AND public.joining_academy(p.id) IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p.id)
    AND EXISTS (SELECT 1 FROM public.joining_parts(p.id) x WHERE x.state <> 'done')
  ON CONFLICT (player_id) DO UPDATE SET reminded_at = now() WHERE j.reminded_at IS NULL OR j.reminded_at < now() - interval '20 hours';
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Trips start from the same answers
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_now text := pg_get_functiondef('public.open_trip(uuid)'::regprocedure);
  v_reply text := $r$'passportUntil', r.passport_until) END) ORDER BY p.name), '[]'::jsonb)$r$;
  v_from text := $r$LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id
      WHERE tp.trip_id = p_trip AND v_trip.status <> 'draft'$r$;
  v_next text;
BEGIN
  -- Only what a family sees of its own, before it has replied. What staff read is still the reply alone.
  v_next := replace(v_now, v_reply, $r$'passportUntil', r.passport_until)
          WHEN a.may AND j.contacts_at IS NOT NULL AND public.joining_academy(p.id) IS NOT NULL THEN jsonb_build_object('treatmentOk', j.treatment_ok, 'contactOneName', j.contact_one_name, 'contactOnePhone', j.contact_one_phone,
          'contactTwoName', j.contact_two_name, 'contactTwoPhone', j.contact_two_phone, 'medical', NULLIF(left(concat_ws(E'\n', NULLIF(btrim(m.conditions), ''), NULLIF(btrim(m.treatment), '')), 2000), ''), 'dietary', j.dietary, 'passportUntil', NULL) END) ORDER BY p.name), '[]'::jsonb)$r$);
  v_next := replace(v_next, v_from, $r$LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id
      LEFT JOIN public.player_joining j ON j.player_id = p.id LEFT JOIN public.player_medical m ON m.player_id = p.id
      WHERE tp.trip_id = p_trip AND v_trip.status <> 'draft'$r$);
  IF v_next NOT LIKE '%player_joining j ON%' OR v_next NOT LIKE '%j.contacts_at IS NOT NULL%' THEN
    RAISE EXCEPTION 'open_trip is not the version this change expects';
  END IF;
  EXECUTE v_next;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Keeping it no longer than needed, and who may call what
-- ---------------------------------------------------------------------------
CREATE FUNCTION public.clear_left_joining()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  DELETE FROM public.player_joining j USING public.players p WHERE p.id = j.player_id
    AND ((COALESCE(p.status, 'active') IN ('left', 'inactive') AND COALESCE(p.leave_date::date, p.updated_at::date) < current_date - 28)
      OR (NOT EXISTS (SELECT 1 FROM public.academy_squads s WHERE s.team_id = p.team_id) AND j.updated_at < now() - interval '28 days'));
$$;
DO $$
DECLARE
  x text;
BEGIN
  FOREACH x IN ARRAY ARRAY['my_joining()', 'save_joining(uuid, text, jsonb)', 'academy_joining(uuid)', 'player_joining_card(uuid)', 'joining_put_right(uuid)', 'joining_reminded(uuid)', 'follows_joining(uuid)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon', x);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated, service_role', x);
  END LOOP;
  FOREACH x IN ARRAY ARRAY['joining_academy(uuid)', 'answers_joining(uuid, uuid)', 'joining_asked_from(uuid)', 'joining_permissions(uuid)', 'joining_documents(uuid)', 'joining_parts(uuid)', 'joining_alert_people(uuid)', 'clear_left_joining()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', x);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', x);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('clear-left-joining', '27 4 * * *', 'SELECT public.clear_left_joining()');
  END IF;
END;
$$;
