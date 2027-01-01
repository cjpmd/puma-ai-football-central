-- The development passport: who the player is, what they have played and how they have come on, for the family to take away.
-- It still holds nothing the family can't already see. Injuries, growth, school, wellbeing, ratings and tracker numbers stay out.
CREATE TABLE public.academy_passports (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  -- The player's own, written by them or their family.
  about text CHECK (length(about) <= 1000),
  foot text CHECK (foot IN ('right', 'left', 'both')),
  likes_to_play text CHECK (length(likes_to_play) <= 120),
  words_at timestamptz,
  -- The closing words of whoever leads the academy.
  summary text CHECK (length(summary) <= 2000),
  summary_by_name text,
  summary_at timestamptz
);
ALTER TABLE public.academy_passports ENABLE ROW LEVEL SECURITY;
-- No policy: it is read and written only through the functions below.
REVOKE ALL ON public.academy_passports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.academy_passports TO service_role;

CREATE OR REPLACE FUNCTION public.leads_player_academy(p_player uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.players p JOIN public.academy_squads s ON s.team_id = p.team_id WHERE p.id = p_player AND public.leads_academy(s.academy_id));
$$;

CREATE OR REPLACE FUNCTION public.save_passport_words(p_player uuid, p_about text, p_foot text, p_likes text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_linked_to_player(auth.uid(), p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_passports AS x (player_id, about, foot, likes_to_play, words_at)
  VALUES (p_player, NULLIF(btrim(p_about), ''), NULLIF(p_foot, ''), NULLIF(btrim(p_likes), ''), now())
  ON CONFLICT (player_id) DO UPDATE SET about = EXCLUDED.about, foot = EXCLUDED.foot, likes_to_play = EXCLUDED.likes_to_play, words_at = now();
END;
$$;

-- Empty takes it away again.
CREATE OR REPLACE FUNCTION public.save_passport_summary(p_player uuid, p_summary text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_summary text := NULLIF(btrim(p_summary), '');
BEGIN
  IF NOT public.leads_player_academy(p_player) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.academy_passports AS x (player_id, summary, summary_by_name, summary_at)
  VALUES (p_player, v_summary, CASE WHEN v_summary IS NOT NULL THEN public.my_name() END, CASE WHEN v_summary IS NOT NULL THEN now() END)
  ON CONFLICT (player_id) DO UPDATE SET summary = EXCLUDED.summary, summary_by_name = EXCLUDED.summary_by_name, summary_at = EXCLUDED.summary_at;
END;
$$;

-- As before, with who they are, what they have played, tests, clips and the words above.
CREATE OR REPLACE FUNCTION public.player_passport(p_player uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_linked boolean := public.is_linked_to_player(auth.uid(), p_player);
  v_self boolean := EXISTS (SELECT 1 FROM public.user_players up WHERE up.user_id = auth.uid() AND up.player_id = p_player AND up.relationship = 'self');
BEGIN
  IF NOT (v_linked OR public.coaches_academy_player(p_player)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  RETURN (
    WITH played AS (
      -- A season runs from July. A team that keeps match numbers from families keeps them out of here too, whoever is looking.
      -- Staff see only what was played for this club: another club's minutes are the family's to share.
      SELECT x.event_id, et.name AS team, x.position, x.minutes_played AS mins, EXTRACT(YEAR FROM e.date::date - interval '6 months')::integer AS season
      FROM public.event_player_stats x JOIN public.events e ON e.id = x.event_id JOIN public.teams et ON et.id = e.team_id
      JOIN public.players me ON me.id = x.player_id LEFT JOIN public.teams mt ON mt.id = me.team_id
      LEFT JOIN public.team_privacy_settings s ON s.team_id = e.team_id
      WHERE x.player_id = p_player AND x.minutes_played > 0 AND e.date::date <= current_date
        AND CASE WHEN v_self THEN COALESCE(s.show_player_stats_to_players, true) ELSE COALESCE(s.show_player_stats_to_parents, true) END
        AND (v_linked OR et.id = mt.id OR et.club_id = mt.club_id)
    )
    SELECT jsonb_build_object('name', p.name, 'teamName', t.name, 'clubName', c.name,
      'ageGroup', t.age_group, 'photoUrl', p.photo_url,
      'about', w.about, 'foot', w.foot, 'likesToPlay', w.likes_to_play,
      'summary', w.summary, 'summaryBy', w.summary_by_name, 'summaryAt', w.summary_at,
      'mayWrite', v_linked, 'maySum', public.leads_player_academy(p.id),
      'played', (SELECT COALESCE(jsonb_agg(jsonb_build_object('season', q.season, 'team', q.team, 'matches', q.matches, 'minutes', q.mins) ORDER BY q.season DESC, q.mins DESC, q.team), '[]'::jsonb)
        FROM (SELECT d.season, d.team, COUNT(DISTINCT d.event_id)::integer AS matches, SUM(d.mins)::integer AS mins FROM played d GROUP BY 1, 2) q),
      'positions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('season', q.season, 'position', q.position, 'minutes', q.mins) ORDER BY q.season DESC, q.mins DESC, q.position), '[]'::jsonb)
        FROM (SELECT d.season, d.position, SUM(d.mins)::integer AS mins FROM played d WHERE COALESCE(btrim(d.position), '') NOT IN ('', 'SUB', 'TBD') GROUP BY 1, 2) q),
      'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('test', r.test_name, 'unit', r.unit, 'day', r.test_date, 'value', r.value) ORDER BY r.test_name, r.test_date), '[]'::jsonb)
        FROM public.fitness_test_result r WHERE r.player_id = p.id),
      'clips', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'url', l.url, 'startsAt', l.starts_at_seconds, 'goal', g.title) ORDER BY l.created_at DESC), '[]'::jsonb)
        FROM public.academy_goal_clips l JOIN public.academy_goals g ON g.id = l.goal_id WHERE l.player_id = p.id AND l.audience = 'family' AND g.status <> 'dropped'),
      'milestones', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', m.kind, 'day', m.happened_on, 'until', m.ends_on, 'detail', m.detail) ORDER BY m.happened_on DESC), '[]'::jsonb)
        FROM public.academy_milestones m WHERE m.player_id = p.id),
      'goals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('title', g.title, 'corner', g.corner, 'status', g.status, 'since', g.created_at::date, 'changed', g.updated_at::date) ORDER BY g.status = 'achieved' DESC, g.created_at), '[]'::jsonb)
        FROM public.academy_goals g WHERE g.player_id = p.id AND g.status <> 'dropped'),
      'reviews', (SELECT COALESCE(jsonb_agg(jsonb_build_object('on', r.coach_signed_at, 'agreed', r.agreed, 'coach', r.coach_name) ORDER BY r.coach_signed_at DESC), '[]'::jsonb)
        FROM public.academy_reviews r WHERE r.player_id = p.id AND r.coach_signed_at IS NOT NULL),
      'notes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('body', n.body, 'author', n.author_name, 'at', n.created_at) ORDER BY n.created_at DESC), '[]'::jsonb)
        FROM (SELECT * FROM public.academy_notes x WHERE x.player_id = p.id AND x.audience = 'family' ORDER BY x.created_at DESC LIMIT 20) n))
    FROM public.players p LEFT JOIN public.teams t ON t.id = p.team_id LEFT JOIN public.clubs c ON c.id = t.club_id LEFT JOIN public.academy_passports w ON w.player_id = p.id
    WHERE p.id = p_player);
END;
$$;

REVOKE ALL ON FUNCTION public.leads_player_academy(uuid), public.save_passport_words(uuid, text, text, text), public.save_passport_summary(uuid, text), public.player_passport(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leads_player_academy(uuid), public.save_passport_words(uuid, text, text, text), public.save_passport_summary(uuid, text), public.player_passport(uuid) TO authenticated, service_role;
