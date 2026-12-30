-- The caller's own players on each trip that has been shared, and whether each has been answered for.
-- list_trips counts everyone's missing replies for people who run a team, which hides a coach's own child from them.
CREATE OR REPLACE FUNCTION public.my_trip_players()
RETURNS TABLE (trip_id uuid, player_id uuid, name text, going boolean, may_answer boolean, reply_by date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT tp.trip_id, p.id, p.name, r.going, public.answers_for_player(p.id), t.reply_by
  FROM public.team_trip_players tp
  JOIN public.team_trips t ON t.id = tp.trip_id AND t.status <> 'draft'
  JOIN public.players p ON p.id = tp.player_id
  LEFT JOIN public.team_trip_replies r ON r.trip_id = tp.trip_id AND r.player_id = tp.player_id
  WHERE EXISTS (SELECT 1 FROM public.user_players up WHERE up.player_id = p.id AND up.user_id = auth.uid())
  ORDER BY p.name, p.id;
$$;
REVOKE ALL ON FUNCTION public.my_trip_players() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_trip_players() TO authenticated, service_role;
