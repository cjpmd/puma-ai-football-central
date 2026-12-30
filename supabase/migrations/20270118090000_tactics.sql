-- Tactics: drawn like drills, kept by a team, and added to its matches. Unlike the drill library, which anyone with a team
-- can read, these are read by that team's staff alone, or an opponent could open the plan.
CREATE TABLE public.tactics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_by uuid DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 600),
  -- What each line of the team does: gk, def, mid, fwd.
  jobs jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(jobs) = 'object' AND pg_column_size(jobs) < 8000),
  game_format text,
  -- Our formation, when each shirt still stands for one of its positions: a line-up's names are put on by it.
  shape text,
  board jsonb NOT NULL CHECK (jsonb_typeof(board) = 'object' AND pg_column_size(board) < 300000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tactics_team ON public.tactics (team_id);

-- A copy goes into the match, so changing the original later leaves an old match as it was.
CREATE TABLE public.event_tactics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  message text NOT NULL DEFAULT '' CHECK (char_length(message) <= 600),
  jobs jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(jobs) = 'object' AND pg_column_size(jobs) < 8000),
  game_format text,
  shape text,
  -- Which ready-made tactic it is, and the shape it faces, while nobody has changed the drawing: it can then be laid out again
  -- when the line-up plays another formation.
  ready text,
  against text,
  board jsonb NOT NULL CHECK (jsonb_typeof(board) = 'object' AND pg_column_size(board) < 300000),
  place integer NOT NULL DEFAULT 0,
  -- Nobody but the staff sees it until somebody shares it.
  shared boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_tactics_event ON public.event_tactics (event_id, place);

ALTER TABLE public.events ADD COLUMN IF NOT EXISTS tactics_from text NOT NULL DEFAULT 'now';
ALTER TABLE public.events ADD CONSTRAINT events_tactics_from CHECK (tactics_from IN ('now', 'evening', 'meeting'));
COMMENT ON COLUMN public.events.tactics_from IS 'When players and parents see the tactics shared for this match: at once, from 6pm the evening before, or from the meeting time. UK time.';

-- 3 runs the team, 2 is on its staff by name, 1 is a player or parent once it is time, 0 is anyone else.
CREATE FUNCTION public.match_plan_level(p_event uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT COALESCE((SELECT CASE
    WHEN auth.uid() IS NULL THEN 0
    WHEN public.runs_team(e.team_id) THEN 3
    WHEN EXISTS (SELECT 1 FROM public.user_staff us JOIN public.team_staff ts ON ts.id = us.staff_id WHERE us.user_id = auth.uid() AND ts.team_id = e.team_id) THEN 2
    WHEN (now() AT TIME ZONE 'Europe/London') < CASE e.tactics_from
        WHEN 'evening' THEN e.date - 1 + time '18:00'
        WHEN 'meeting' THEN e.date + COALESCE(e.meeting_time, e.start_time, time '00:00')
        ELSE '-infinity'::timestamp END THEN 0
    WHEN EXISTS (SELECT 1 FROM public.user_teams ut WHERE ut.user_id = auth.uid() AND ut.team_id = e.team_id AND ut.role IN ('team_parent', 'parent', 'team_player', 'player')) THEN 1
    WHEN EXISTS (SELECT 1 FROM public.user_players up JOIN public.players p ON p.id = up.player_id WHERE up.user_id = auth.uid()
      AND (p.team_id = e.team_id OR EXISTS (SELECT 1 FROM public.player_call_ups c WHERE c.player_id = p.id AND c.event_id = e.id AND c.status = 'agreed'))) THEN 1
    ELSE 0 END
  FROM public.events e WHERE e.id = p_event), 0);
$$;
REVOKE ALL ON FUNCTION public.match_plan_level(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.match_plan_level(uuid) TO authenticated, service_role;

ALTER TABLE public.tactics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_tactics ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tactics, public.event_tactics FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tactics, public.event_tactics TO authenticated, service_role;
CREATE POLICY "The team's staff keep its tactics" ON public.tactics FOR ALL TO authenticated USING (public.runs_team(team_id)) WITH CHECK (public.runs_team(team_id));
CREATE POLICY "Staff read a match's tactics, and families what is shared" ON public.event_tactics FOR SELECT TO authenticated USING (public.match_plan_level(event_id) >= CASE WHEN shared THEN 1 ELSE 2 END);
CREATE POLICY "Staff add a match's tactics" ON public.event_tactics FOR INSERT TO authenticated WITH CHECK (public.match_plan_level(event_id) = 3);
CREATE POLICY "Staff change a match's tactics" ON public.event_tactics FOR UPDATE TO authenticated USING (public.match_plan_level(event_id) = 3) WITH CHECK (public.match_plan_level(event_id) = 3);
CREATE POLICY "Staff take out a match's tactics" ON public.event_tactics FOR DELETE TO authenticated USING (public.match_plan_level(event_id) = 3);
