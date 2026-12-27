-- Older functions ran with the database's own authority but never asked who was calling. Each now answers only the
-- people it is for: someone asking about themselves, their own child, or a team they run.
-- Also here: reminders that go out once, at the right hour, to the right people; and a plan only a system administrator sets.

-- Nobody signed in means the backend itself or a trigger it set off: these are never granted to signed-out visitors.
CREATE OR REPLACE FUNCTION public.asks_for_self(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NULL OR p_user = auth.uid() OR public.is_global_admin(auth.uid());
$$;
CREATE OR REPLACE FUNCTION public.runs_event(p_event uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT auth.uid() IS NULL OR EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event AND public.runs_team(e.team_id));
$$;
REVOKE ALL ON FUNCTION public.asks_for_self(uuid), public.runs_event(uuid) FROM PUBLIC, anon, authenticated;

-- A person's own roles, teams and sessions
CREATE OR REPLACE FUNCTION public.validate_user_permissions(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    user_roles text[];
    user_teams jsonb;
    user_clubs jsonb;
    result jsonb;
BEGIN
  IF NOT public.asks_for_self(p_user_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

    -- Get user roles
    SELECT roles INTO user_roles
    FROM profiles
    WHERE id = p_user_id;
    
    -- Get user teams with roles
    SELECT jsonb_agg(
        jsonb_build_object(
            'team_id', team_id,
            'role', role
        )
    ) INTO user_teams
    FROM user_teams
    WHERE user_id = p_user_id;
    
    -- Get user clubs with roles
    SELECT jsonb_agg(
        jsonb_build_object(
            'club_id', club_id,
            'role', role
        )
    ) INTO user_clubs
    FROM user_clubs
    WHERE user_id = p_user_id;
    
    -- Build result
    result := jsonb_build_object(
        'user_roles', COALESCE(user_roles, ARRAY[]::text[]),
        'team_memberships', COALESCE(user_teams, '[]'::jsonb),
        'club_memberships', COALESCE(user_clubs, '[]'::jsonb),
        'is_global_admin', 'global_admin' = ANY(COALESCE(user_roles, ARRAY[]::text[]))
    );
    
    -- Log permission check
    PERFORM log_security_event_enhanced(
        'PERMISSION_CHECK',
        jsonb_build_object(
            'checked_user', p_user_id,
            'is_global_admin', 'global_admin' = ANY(COALESCE(user_roles, ARRAY[]::text[]))
        ),
        'low'
    );
    
    RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_session_security(p_user_id uuid, p_ip_address inet DEFAULT NULL::inet, p_user_agent text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    session_count integer;
    is_admin boolean := false;
    suspicious_activity boolean := false;
    result jsonb;
BEGIN
  IF NOT public.asks_for_self(p_user_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

    -- Check if user is admin
    SELECT 'global_admin' = ANY(roles) INTO is_admin
    FROM profiles
    WHERE id = p_user_id;
    
    -- Count active sessions
    SELECT COUNT(*) INTO session_count
    FROM user_sessions
    WHERE user_id = p_user_id
    AND expires_at > now();
    
    -- Check for suspicious activity (multiple IPs, unusual patterns)
    IF p_ip_address IS NOT NULL THEN
        SELECT COUNT(DISTINCT ip_address) > 3 INTO suspicious_activity
        FROM user_sessions
        WHERE user_id = p_user_id
        AND created_at > now() - interval '24 hours';
    END IF;
    
    -- Log session validation
    PERFORM log_security_event_enhanced(
        'SESSION_VALIDATION',
        jsonb_build_object(
            'session_count', session_count,
            'is_admin', is_admin,
            'suspicious_activity', suspicious_activity
        ),
        CASE 
            WHEN suspicious_activity THEN 'high'
            WHEN is_admin THEN 'medium'
            ELSE 'low'
        END,
        p_ip_address,
        p_user_agent
    );
    
    result := jsonb_build_object(
        'session_count', session_count,
        'is_admin', is_admin,
        'suspicious_activity', suspicious_activity,
        'max_sessions', CASE WHEN is_admin THEN 2 ELSE 5 END
    );
    
    RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_user_role_access(p_user_id uuid, p_required_role text, p_resource_type text DEFAULT 'general'::text, p_resource_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    user_roles text[];
    has_access boolean := false;
    result jsonb;
BEGIN
  IF NOT public.asks_for_self(p_user_id) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

    -- Get user roles
    SELECT roles INTO user_roles
    FROM profiles
    WHERE id = p_user_id;
    
    -- Check if user has required role
    has_access := p_required_role = ANY(user_roles);
    
    -- Additional checks for global admin
    IF 'global_admin' = ANY(user_roles) THEN
        has_access := true;
    END IF;
    
    -- Resource-specific access checks
    IF p_resource_type = 'team' AND p_resource_id IS NOT NULL THEN
        has_access := has_access OR EXISTS (
            SELECT 1 FROM user_teams
            WHERE user_id = p_user_id
            AND team_id = p_resource_id
            AND role = ANY(ARRAY['team_manager', 'team_assistant_manager', 'team_coach'])
        );
    ELSIF p_resource_type = 'club' AND p_resource_id IS NOT NULL THEN
        has_access := has_access OR EXISTS (
            SELECT 1 FROM user_clubs
            WHERE user_id = p_user_id
            AND club_id = p_resource_id
            AND role = ANY(ARRAY['club_admin', 'club_chair'])
        );
    END IF;
    
    -- Log access attempt
    PERFORM log_security_event_enhanced(
        'ROLE_ACCESS_CHECK',
        jsonb_build_object(
            'required_role', p_required_role,
            'user_roles', user_roles,
            'resource_type', p_resource_type,
            'resource_id', p_resource_id,
            'access_granted', has_access
        ),
        CASE WHEN NOT has_access THEN 'medium' ELSE 'low' END
    );
    
    result := jsonb_build_object(
        'has_access', has_access,
        'user_roles', user_roles,
        'required_role', p_required_role
    );
    
    RETURN result;
END;
$function$;

-- Someone signed in counts only against their own limit, so nobody can use up another person's.
CREATE OR REPLACE FUNCTION public.check_rate_limit_enhanced(p_action_type text, p_user_id uuid DEFAULT NULL::uuid, p_ip_address inet DEFAULT NULL::inet)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    config_record RECORD;
    rl RECORD;
    attempts integer := 0;
    is_blocked boolean := false;
    block_until timestamp with time zone := NULL;
BEGIN
    p_user_id := COALESCE(auth.uid(), p_user_id);

    SELECT * INTO config_record
    FROM rate_limiting_config
    WHERE action_type = p_action_type;

    IF NOT FOUND THEN
        config_record.max_attempts := 5;
        config_record.window_minutes := 15;
        config_record.block_duration_minutes := 30;
    END IF;

    -- Nothing to key on: allow without counting
    IF p_user_id IS NULL AND p_ip_address IS NULL THEN
        RETURN jsonb_build_object(
            'is_blocked', false,
            'violation_count', 0,
            'max_attempts', config_record.max_attempts,
            'blocked_until', NULL,
            'window_minutes', config_record.window_minutes
        );
    END IF;

    SELECT * INTO rl
    FROM rate_limits
    WHERE action = p_action_type
      AND ((p_user_id IS NOT NULL AND user_id = p_user_id)
        OR (p_user_id IS NULL AND ip_address = p_ip_address))
    ORDER BY window_start DESC NULLS LAST
    LIMIT 1
    FOR UPDATE;

    IF rl.id IS NOT NULL AND rl.blocked_until IS NOT NULL AND rl.blocked_until > now() THEN
        -- Currently blocked
        is_blocked := true;
        block_until := rl.blocked_until;
        attempts := COALESCE(rl.attempt_count, 0);
    ELSIF rl.id IS NOT NULL AND rl.window_start IS NOT NULL
          AND rl.window_start > now() - (config_record.window_minutes || ' minutes')::interval THEN
        -- Inside the current window: count this attempt
        attempts := COALESCE(rl.attempt_count, 0) + 1;
        IF attempts > config_record.max_attempts THEN
            is_blocked := true;
            block_until := now() + (config_record.block_duration_minutes || ' minutes')::interval;
            UPDATE rate_limits
            SET attempt_count = attempts, blocked_until = block_until
            WHERE id = rl.id;
            -- Audit trail only — must never abort the block itself (e.g. the
            -- user_id FK to auth.users fails for since-deleted users).
            BEGIN
                INSERT INTO rate_limit_violations (
                    action_type, user_id, ip_address, violation_count,
                    blocked_until, window_start
                ) VALUES (
                    p_action_type, p_user_id, p_ip_address, attempts,
                    block_until, rl.window_start
                );
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
        ELSE
            UPDATE rate_limits SET attempt_count = attempts WHERE id = rl.id;
        END IF;
    ELSE
        -- No row yet, or the previous window expired: start a new window
        attempts := 1;
        IF rl.id IS NOT NULL THEN
            UPDATE rate_limits
            SET attempt_count = 1, window_start = now(), blocked_until = NULL
            WHERE id = rl.id;
        ELSE
            INSERT INTO rate_limits (id, user_id, ip_address, action, attempt_count, window_start)
            VALUES (gen_random_uuid(), p_user_id, p_ip_address, p_action_type, 1, now());
        END IF;
    END IF;

    PERFORM log_security_event_enhanced(
        'RATE_LIMIT_CHECK',
        jsonb_build_object(
            'action_type', p_action_type,
            'violation_count', attempts,
            'max_attempts', config_record.max_attempts,
            'is_blocked', is_blocked
        ),
        CASE WHEN is_blocked THEN 'high' ELSE 'low' END,
        p_ip_address
    );

    RETURN jsonb_build_object(
        'is_blocked', is_blocked,
        'violation_count', attempts,
        'max_attempts', config_record.max_attempts,
        'blocked_until', block_until,
        'window_minutes', config_record.window_minutes
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_user_event_roles(p_event_id uuid, p_user_id uuid)
 RETURNS TABLE(role text, source_id uuid, source_type text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (public.asks_for_self(p_user_id) OR public.runs_event(p_event_id)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  -- 1) Player roles (direct or parent-linked via user_players)
  RETURN QUERY
  SELECT
    'player'::text AS role,
    up.player_id    AS source_id,
    'player_link'::text AS source_type
  FROM user_players up
  JOIN players p ON up.player_id = p.id
  JOIN events  e ON e.id = p_event_id
  WHERE up.user_id = p_user_id
    AND p.team_id = e.team_id;

  -- 2) Staff roles via explicit user_staff -> team_staff link
  RETURN QUERY
  SELECT
    'staff'::text AS role,
    us.staff_id   AS source_id,
    'staff_link'::text AS source_type
  FROM user_staff us
  JOIN team_staff ts ON us.staff_id = ts.id
  JOIN events     e  ON e.id = p_event_id
  WHERE us.user_id = p_user_id
    AND ts.team_id = e.team_id;

  -- 3) Staff roles via user_teams (team_manager / coach / assistant_manager / etc).
  --    These users may not have a team_staff row but they still act as staff for
  --    availability purposes. Use the user's id as source_id since there is no
  --    team_staff row to reference. De-dupe against (2) by excluding users that
  --    already have a user_staff link for this team.
  RETURN QUERY
  SELECT
    'staff'::text AS role,
    p_user_id     AS source_id,
    'user_team'::text AS source_type
  FROM user_teams ut
  JOIN events e ON e.id = p_event_id
  WHERE ut.user_id = p_user_id
    AND ut.team_id = e.team_id
    AND ut.role = ANY (ARRAY[
      'team_manager',
      'team_assistant_manager',
      'team_coach',
      'manager',
      'assistant_manager',
      'coach',
      'assistant_coach',
      'staff',
      'admin'
    ])
    AND NOT EXISTS (
      SELECT 1
      FROM user_staff us2
      JOIN team_staff ts2 ON ts2.id = us2.staff_id
      WHERE us2.user_id = p_user_id
        AND ts2.team_id = e.team_id
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_consolidated_team_staff(p_team_id uuid)
 RETURNS TABLE(id uuid, name text, email text, role text, user_id uuid, is_linked boolean, source_type text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_runs boolean := auth.uid() IS NULL OR public.runs_team(p_team_id) OR public.coaches_academy_team(p_team_id);
BEGIN
  -- A family in the team sees who its staff are; email addresses are for the people who run it.
  IF NOT v_runs
    AND NOT EXISTS (SELECT 1 FROM user_teams x WHERE x.team_id = p_team_id AND x.user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM user_players x JOIN players y ON y.id = x.player_id WHERE y.team_id = p_team_id AND x.user_id = auth.uid())
    AND NOT EXISTS (SELECT 1 FROM teams x JOIN user_clubs y ON y.club_id = x.club_id WHERE x.id = p_team_id AND y.user_id = auth.uid())
  THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT 
    ts.id,
    COALESCE(p.name, ts.name, 'Unknown User') as name,
    CASE WHEN v_runs THEN COALESCE(p.email, ts.email) END as email,
    ts.role,
    us.user_id,
    (us.user_id IS NOT NULL) as is_linked,
    'team_staff'::text as source_type
  FROM team_staff ts
  LEFT JOIN user_staff us ON us.staff_id = ts.id
  LEFT JOIN profiles p ON p.id = us.user_id
  WHERE ts.team_id = p_team_id

  UNION

  SELECT
    ut.id,
    COALESCE(p.name, CASE WHEN v_runs THEN p.email END, 'Unknown User') as name,
    CASE WHEN v_runs THEN p.email END,
    ut.role,
    ut.user_id,
    true as is_linked,
    'user_teams'::text as source_type
  FROM user_teams ut
  JOIN profiles p ON p.id = ut.user_id
  WHERE ut.team_id = p_team_id
    AND ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'coach', 'staff', 'helper', 'team_helper')
  
  ORDER BY name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.remove_unavailable_player_from_event(p_event_id uuid, p_user_id uuid, p_player_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_player_id UUID;
  v_removed_count INTEGER := 0;
  v_result JSONB;
BEGIN
  -- The player's own family, or whoever runs the event's team.
  IF NOT public.runs_event(p_event_id)
    AND NOT (public.is_linked_to_player(auth.uid(), p_player_id) OR (p_player_id IS NULL AND p_user_id = auth.uid())) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  -- Get player_id if not provided
  IF p_player_id IS NULL THEN
    SELECT player_id INTO v_player_id
    FROM user_players
    WHERE user_id = p_user_id
    LIMIT 1;
  ELSE
    v_player_id := p_player_id;
  END IF;

  -- If no player found, return early
  IF v_player_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'No player found for user',
      'removed_from_squad', 0,
      'removed_from_formations', 0
    );
  END IF;

  -- 1. Remove from team_squads
  DELETE FROM team_squads
  WHERE event_id = p_event_id
    AND player_id = v_player_id;
  
  GET DIAGNOSTICS v_removed_count = ROW_COUNT;

  -- 2. Remove from event_selections (all periods)
  UPDATE event_selections
  SET 
    -- Remove from player_positions JSONB
    player_positions = (
      SELECT COALESCE(jsonb_agg(pos), '[]'::jsonb)
      FROM jsonb_array_elements(player_positions) AS pos
      WHERE NOT (
        (pos->>'playerId' IS NOT NULL AND (pos->>'playerId')::uuid = v_player_id)
        OR (pos->>'player_id' IS NOT NULL AND (pos->>'player_id')::uuid = v_player_id)
      )
    ),
    -- Remove from substitute_players JSONB (handles string UUIDs in array)
    substitute_players = (
      SELECT COALESCE(jsonb_agg(to_jsonb(sub)), '[]'::jsonb)
      FROM jsonb_array_elements_text(COALESCE(substitute_players, '[]'::jsonb)) AS sub
      WHERE sub::uuid != v_player_id
    ),
    -- Clear captain if this player was captain
    captain_id = CASE 
      WHEN captain_id = v_player_id THEN NULL 
      ELSE captain_id 
    END,
    updated_at = NOW()
  WHERE event_id = p_event_id;

  -- Build result
  v_result := jsonb_build_object(
    'success', true,
    'player_id', v_player_id,
    'removed_from_squad', v_removed_count,
    'message', 'Player removed from event due to unavailability'
  );

  RETURN v_result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.calculate_event_score(event_uuid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    score_data jsonb := '{}'::jsonb;
    team1_exists boolean := false;
    team2_exists boolean := false;
    team1_goals integer := 0;
    team2_goals integer := 0;
BEGIN
  IF NOT (public.runs_event(event_uuid) OR public.sees_session(event_uuid) OR EXISTS (
    SELECT 1 FROM events e WHERE e.id = event_uuid AND (public.coaches_academy_team(e.team_id)
      OR EXISTS (SELECT 1 FROM teams t JOIN user_clubs uc ON uc.club_id = t.club_id WHERE t.id = e.team_id AND uc.user_id = auth.uid())))) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

    -- Check if team 1 exists for this event
    SELECT EXISTS(
        SELECT 1 FROM event_selections 
        WHERE event_id = event_uuid 
        AND team_number = 1
    ) INTO team1_exists;
    
    -- Check if team 2 exists for this event
    SELECT EXISTS(
        SELECT 1 FROM event_selections 
        WHERE event_id = event_uuid 
        AND team_number = 2
    ) INTO team2_exists;
    
    -- Only count goals if the team exists
    IF team1_exists THEN
        SELECT COUNT(*)
        INTO team1_goals
        FROM match_events me
        WHERE me.event_id = event_uuid
        AND me.event_type = 'goal'
        AND me.team_id IN (
            SELECT DISTINCT es.team_id
            FROM event_selections es
            WHERE es.event_id = event_uuid
            AND es.team_number = 1
        );
        
        score_data := score_data || jsonb_build_object('team_1', team1_goals::text);
    END IF;
    
    IF team2_exists THEN
        SELECT COUNT(*)
        INTO team2_goals
        FROM match_events me
        WHERE me.event_id = event_uuid
        AND me.event_type = 'goal'
        AND me.team_id IN (
            SELECT DISTINCT es.team_id
            FROM event_selections es
            WHERE es.event_id = event_uuid
            AND es.team_number = 2
        );
        
        score_data := score_data || jsonb_build_object('team_2', team2_goals::text);
    END IF;
    
    RETURN score_data;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_player_match_stats(player_uuid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    total_games_count INTEGER;
    total_minutes_count INTEGER;
    captain_games_count INTEGER;
    potm_count INTEGER;
    total_goals_count INTEGER;
    total_assists_count INTEGER;
    total_saves_count INTEGER;
    yellow_cards_count INTEGER;
    red_cards_count INTEGER;
    minutes_by_pos JSONB;
    performance_category_stats JSONB;
    recent_games_data JSONB;
BEGIN
  -- Also set off by a change to the match itself, where the rules on that have already decided.
  IF pg_trigger_depth() = 0 AND auth.uid() IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM players p WHERE p.id = player_uuid AND public.runs_team(p.team_id))
    AND NOT EXISTS (SELECT 1 FROM event_player_stats s JOIN events e ON e.id = s.event_id WHERE s.player_id = player_uuid AND public.runs_team(e.team_id)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

    -- Calculate total games (count distinct events where player played)
    SELECT COUNT(DISTINCT event_id)
    INTO total_games_count
    FROM event_player_stats eps
    JOIN events e ON eps.event_id = e.id
    WHERE eps.player_id = player_uuid
    AND eps.minutes_played > 0
    AND e.date <= CURRENT_DATE;

    -- Calculate total minutes across all periods
    SELECT COALESCE(SUM(eps.minutes_played), 0)
    INTO total_minutes_count
    FROM event_player_stats eps
    JOIN events e ON eps.event_id = e.id
    WHERE eps.player_id = player_uuid
    AND eps.minutes_played > 0
    AND e.date <= CURRENT_DATE;

    -- Calculate captain games
    SELECT COUNT(DISTINCT event_id)
    INTO captain_games_count
    FROM event_player_stats eps
    JOIN events e ON eps.event_id = e.id
    WHERE eps.player_id = player_uuid
    AND eps.is_captain = true
    AND e.date <= CURRENT_DATE;

    -- Calculate POTM count
    SELECT COUNT(*)
    INTO potm_count
    FROM events e
    WHERE e.player_of_match_id = player_uuid
    AND e.date <= CURRENT_DATE;

    -- Calculate match events statistics (FIXED: Removed ambiguous JOIN)
    SELECT 
        COUNT(*) FILTER (WHERE me.event_type = 'goal'),
        COUNT(*) FILTER (WHERE me.event_type = 'assist'),
        COUNT(*) FILTER (WHERE me.event_type = 'save'),
        COUNT(*) FILTER (WHERE me.event_type = 'yellow_card'),
        COUNT(*) FILTER (WHERE me.event_type = 'red_card')
    INTO 
        total_goals_count,
        total_assists_count,
        total_saves_count,
        yellow_cards_count,
        red_cards_count
    FROM match_events me
    WHERE me.player_id = player_uuid
    AND me.event_id IN (SELECT e.id FROM events e WHERE e.date <= CURRENT_DATE);

    -- Calculate total minutes by position across all games
    SELECT COALESCE(
        jsonb_object_agg(position, total_minutes),
        '{}'::jsonb
    )
    INTO minutes_by_pos
    FROM (
        SELECT 
            eps.position,
            SUM(eps.minutes_played) as total_minutes
        FROM event_player_stats eps
        JOIN events e ON eps.event_id = e.id
        WHERE eps.player_id = player_uuid
        AND eps.position IS NOT NULL
        AND eps.minutes_played > 0
        AND e.date <= CURRENT_DATE
        GROUP BY eps.position
    ) pos_stats;

    -- Calculate performance category statistics
    SELECT COALESCE(
        jsonb_object_agg(
            category_name,
            jsonb_build_object(
                'games', games_count,
                'minutes', total_minutes,
                'captainGames', captain_games,
                'averageMinutes', ROUND(total_minutes::decimal / games_count, 1)
            )
        ),
        '{}'::jsonb
    )
    INTO performance_category_stats
    FROM (
        SELECT 
            COALESCE(pc.name, 'No Category') as category_name,
            COUNT(DISTINCT eps.event_id) as games_count,
            SUM(eps.minutes_played) as total_minutes,
            COUNT(DISTINCT eps.event_id) FILTER (WHERE eps.is_captain = true) as captain_games
        FROM event_player_stats eps
        JOIN events e ON eps.event_id = e.id
        LEFT JOIN performance_categories pc ON eps.performance_category_id = pc.id
        WHERE eps.player_id = player_uuid
        AND eps.minutes_played > 0
        AND e.date <= CURRENT_DATE
        GROUP BY pc.name
    ) category_stats;

    -- Get recent games with position aggregation AND match events per game (FIXED: No ambiguity)
    WITH position_totals_per_game AS (
        SELECT 
            eps.event_id,
            eps.position,
            SUM(eps.minutes_played) as position_minutes
        FROM event_player_stats eps
        JOIN events e ON eps.event_id = e.id
        WHERE eps.player_id = player_uuid
        AND eps.position IS NOT NULL
        AND eps.minutes_played > 0
        AND e.date <= CURRENT_DATE
        GROUP BY eps.event_id, eps.position
    ),
    match_events_per_game AS (
        SELECT 
            me.event_id,
            COUNT(*) FILTER (WHERE me.event_type = 'goal') as goals,
            COUNT(*) FILTER (WHERE me.event_type = 'assist') as assists,
            COUNT(*) FILTER (WHERE me.event_type = 'save') as saves,
            COUNT(*) FILTER (WHERE me.event_type = 'yellow_card') as yellow_cards,
            COUNT(*) FILTER (WHERE me.event_type = 'red_card') as red_cards
        FROM match_events me
        WHERE me.player_id = player_uuid
        AND me.event_id IN (SELECT e.id FROM events e WHERE e.date <= CURRENT_DATE)
        GROUP BY me.event_id
    ),
    game_info AS (
        SELECT DISTINCT
            e.id as event_id,
            e.date,
            e.opponent,
            e.title,
            e.player_of_match_id,
            MAX(pc.name) as performance_category,
            bool_or(eps.is_captain) as is_captain,
            bool_or(eps.is_substitute) as was_substitute,
            SUM(eps.minutes_played) as total_game_minutes
        FROM event_player_stats eps
        JOIN events e ON eps.event_id = e.id
        LEFT JOIN performance_categories pc ON eps.performance_category_id = pc.id
        WHERE eps.player_id = player_uuid
        AND e.date <= CURRENT_DATE
        GROUP BY e.id, e.date, e.opponent, e.title, e.player_of_match_id
    ),
    game_positions AS (
        SELECT 
            gi.event_id,
            gi.date,
            gi.opponent,
            gi.title,
            gi.player_of_match_id,
            gi.performance_category,
            gi.is_captain,
            gi.was_substitute,
            gi.total_game_minutes,
            jsonb_object_agg(pt.position, pt.position_minutes) FILTER (WHERE pt.position IS NOT NULL) as minutes_by_position_per_game,
            COALESCE(me.goals, 0) as goals,
            COALESCE(me.assists, 0) as assists,
            COALESCE(me.saves, 0) as saves,
            COALESCE(me.yellow_cards, 0) as yellow_cards,
            COALESCE(me.red_cards, 0) as red_cards
        FROM game_info gi
        LEFT JOIN position_totals_per_game pt ON pt.event_id = gi.event_id
        LEFT JOIN match_events_per_game me ON me.event_id = gi.event_id
        GROUP BY gi.event_id, gi.date, gi.opponent, gi.title, gi.player_of_match_id, 
                 gi.performance_category, gi.is_captain, gi.was_substitute, gi.total_game_minutes,
                 me.goals, me.assists, me.saves, me.yellow_cards, me.red_cards
        ORDER BY gi.date DESC
        LIMIT 10
    )
    SELECT COALESCE(
        jsonb_agg(
            jsonb_build_object(
                'id', gp.event_id,
                'date', gp.date,
                'opponent', COALESCE(gp.opponent, 'Unknown'),
                'performanceCategory', gp.performance_category,
                'minutes', gp.total_game_minutes,
                'minutesByPosition', COALESCE(gp.minutes_by_position_per_game, '{}'::jsonb),
                'captain', gp.is_captain,
                'playerOfTheMatch', gp.player_of_match_id = player_uuid,
                'wasSubstitute', gp.was_substitute,
                'goals', gp.goals,
                'assists', gp.assists,
                'saves', gp.saves,
                'yellowCards', gp.yellow_cards,
                'redCards', gp.red_cards
            )
        ),
        '[]'::jsonb
    )
    INTO recent_games_data
    FROM game_positions gp;

    -- Update the player's match_stats with all statistics including match events
    UPDATE players
    SET match_stats = jsonb_build_object(
        'totalGames', total_games_count,
        'totalMinutes', total_minutes_count,
        'totalGoals', total_goals_count,
        'totalAssists', total_assists_count,
        'totalSaves', total_saves_count,
        'yellowCards', yellow_cards_count,
        'redCards', red_cards_count,
        'captainGames', captain_games_count,
        'playerOfTheMatchCount', potm_count,
        'minutesByPosition', minutes_by_pos,
        'performanceCategoryStats', performance_category_stats,
        'recentGames', recent_games_data
    ),
    updated_at = now()
    WHERE id = player_uuid;
END;
$function$;

-- For the backend alone, or no longer used. backup_event_selections() handed every team's selections to anyone signed in.
REVOKE ALL ON FUNCTION public.backup_event_selections(), public.send_availability_notifications(uuid),
  public.update_availability_status(uuid, uuid, text, text), public.cleanup_expired_notification_tokens(), public.generate_secure_notification_token()
  FROM PUBLIC, anon, authenticated;

-- Invitations --------------------------------------------------------------------------------------------------------

-- One invitation for each person and child. It was one for each person, so a parent of two in a team stopped the whole
-- team being invited.
ALTER TABLE public.event_invitations DROP CONSTRAINT event_invitations_event_id_user_id_invitee_type_key;
ALTER TABLE public.event_invitations ADD CONSTRAINT event_invitations_once
  UNIQUE NULLS NOT DISTINCT (event_id, invitee_type, user_id, player_id, staff_id);

-- An invitation starts a waiting reply, and never touches one already given. One reply for each child, however many
-- parents are asked; an account holds one, so a second child's belongs to the child alone.
CREATE OR REPLACE FUNCTION public.start_waiting_reply()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.user_id IS NULL OR (NEW.invitee_type <> 'staff' AND NEW.player_id IS NULL) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.event_availability (event_id, user_id, player_id, role, status, notification_sent_at)
  VALUES (NEW.event_id, NEW.user_id, NEW.player_id, CASE NEW.invitee_type WHEN 'staff' THEN 'staff' ELSE 'player' END, 'pending', now())
  ON CONFLICT DO NOTHING;
  IF NOT FOUND AND NEW.player_id IS NOT NULL THEN
    INSERT INTO public.event_availability (event_id, user_id, player_id, role, status, notification_sent_at)
    VALUES (NEW.event_id, NULL, NEW.player_id, 'player', 'pending', now())
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.start_waiting_reply() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER start_waiting_reply AFTER INSERT ON public.event_invitations FOR EACH ROW EXECUTE FUNCTION public.start_waiting_reply();

-- Reminders ---------------------------------------------------------------------------------------------------------

-- Who an event asked: whoever was invited, or the whole team when nobody was picked. player_id is empty for staff.
CREATE OR REPLACE FUNCTION public.event_people(p_events uuid[], p_user uuid DEFAULT NULL)
RETURNS TABLE(event_id uuid, user_id uuid, player_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  WITH e AS (
    SELECT x.id, x.team_id, EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = x.id) AS picked
    FROM public.events x WHERE x.id = ANY (p_events))
  SELECT e.id, up.user_id, p.id
  FROM public.user_players up JOIN public.players p ON p.id = up.player_id
    JOIN e ON CASE WHEN e.picked THEN EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id AND i.player_id = p.id) ELSE e.team_id = p.team_id END
  WHERE (p_user IS NULL OR up.user_id = p_user) AND COALESCE(p.status, 'active') NOT IN ('left', 'inactive')
  UNION
  SELECT e.id, s.user_id, NULL
  FROM (
      SELECT ut.team_id, ut.user_id, NULL::uuid AS staff_id FROM public.user_teams ut
        WHERE ut.role IN ('team_manager', 'team_assistant_manager', 'team_coach', 'manager', 'assistant_manager', 'coach', 'assistant_coach', 'staff')
      UNION ALL
      SELECT ts.team_id, us.user_id, ts.id FROM public.team_staff ts JOIN public.user_staff us ON us.staff_id = ts.id
    ) s JOIN e ON e.team_id = s.team_id
  WHERE (p_user IS NULL OR s.user_id = p_user)
    AND (NOT e.picked OR EXISTS (SELECT 1 FROM public.event_invitations i WHERE i.event_id = e.id
      AND (i.staff_id = s.staff_id OR (i.invitee_type = 'staff' AND i.user_id = s.user_id))));
$$;
REVOKE ALL ON FUNCTION public.event_people(uuid[], uuid) FROM PUBLIC, anon, authenticated;

-- Which of these events asked the person signed in, and for which of their children. A family can read only its own
-- invitations, so it can't tell by itself whether everyone was asked or somebody else was.
CREATE OR REPLACE FUNCTION public.events_asking_me(p_events uuid[])
RETURNS TABLE(event_id uuid, player_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT x.event_id, x.player_id FROM public.event_people(p_events, auth.uid()) x WHERE auth.uid() IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.events_asking_me(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.events_asking_me(uuid[]) TO authenticated;

-- Who a reminder is for, without those who already said they can't make it. A parent is reminded while any of their
-- children may still be going.
CREATE OR REPLACE FUNCTION public.reminder_people(p_event uuid)
RETURNS TABLE(user_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT DISTINCT x.user_id FROM public.event_people(ARRAY[p_event]) x
  WHERE NOT EXISTS (SELECT 1 FROM public.event_availability a WHERE a.event_id = p_event AND a.status = 'unavailable'
    AND CASE WHEN x.player_id IS NULL THEN a.role = 'staff' AND a.user_id = x.user_id ELSE a.player_id = x.player_id END);
$$;
REVOKE ALL ON FUNCTION public.reminder_people(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reminder_people(uuid) TO service_role;

-- The waiting reminders are replaced each time, because every save of an event used to add another pair. Times are UK
-- time: they were read as UTC, so summer reminders came an hour late.
CREATE OR REPLACE FUNCTION public.schedule_event_reminders(p_event_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_event public.events;
  v_people jsonb;
  v_early timestamptz;
  v_morning timestamptz;
  v_where text;
BEGIN
  SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
  IF v_event.id IS NULL THEN
    RAISE EXCEPTION 'Event not found: %', p_event_id;
  END IF;
  DELETE FROM public.scheduled_notifications
  WHERE event_id = p_event_id AND status = 'pending' AND notification_type IN ('morning_reminder', '3_hour_reminder');
  IF v_event.date < current_date - 1 THEN
    RETURN;
  END IF;

  SELECT COALESCE(jsonb_agg(r.user_id), '[]'::jsonb) INTO v_people FROM public.reminder_people(p_event_id) r;
  v_early := (v_event.date + v_event.start_time) AT TIME ZONE 'Europe/London' - interval '3 hours';
  v_morning := (v_event.date + time '08:00') AT TIME ZONE 'Europe/London';
  v_where := COALESCE(', ' || NULLIF(btrim(v_event.location), ''), '');

  IF v_early > now() THEN
    INSERT INTO public.scheduled_notifications (event_id, notification_type, scheduled_time, target_users, notification_data)
    VALUES (p_event_id, '3_hour_reminder', v_early, v_people, jsonb_build_object('event_type', v_event.event_type,
      'title', 'Starting in 3 hours', 'body', v_event.title || ' starts at ' || to_char(v_event.start_time, 'HH24:MI') || v_where));
  END IF;
  -- Not for an early start, when it would land beside or after the other one.
  IF v_morning > now() AND (v_early IS NULL OR v_early > v_morning) THEN
    INSERT INTO public.scheduled_notifications (event_id, notification_type, scheduled_time, target_users, notification_data)
    VALUES (p_event_id, 'morning_reminder', v_morning, v_people, jsonb_build_object('event_type', v_event.event_type,
      'title', 'Today: ' || v_event.title,
      'body', COALESCE('Starts at ' || to_char(v_event.start_time, 'HH24:MI'), 'Open it to see the details') || v_where));
  END IF;
END;
$$;
-- The trigger now runs with its own authority, so nobody needs to call the function themselves.
ALTER FUNCTION public.trigger_schedule_event_reminders() SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.schedule_event_reminders(uuid), public.trigger_schedule_event_reminders() FROM PUBLIC, anon, authenticated;

-- Takes what is due, each once, however many runs overlap. Anything long past is dropped, not sent late.
CREATE OR REPLACE FUNCTION public.take_due_notifications()
RETURNS SETOF public.scheduled_notifications LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.scheduled_notifications SET status = 'cancelled', updated_at = now()
  WHERE status = 'pending' AND scheduled_time < now() - interval '1 hour';
  RETURN QUERY
    UPDATE public.scheduled_notifications n SET status = 'sent', sent_at = now(), updated_at = now()
    WHERE n.id IN (SELECT x.id FROM public.scheduled_notifications x
      WHERE x.status = 'pending' AND x.scheduled_time <= now() ORDER BY x.scheduled_time LIMIT 200 FOR UPDATE SKIP LOCKED)
    RETURNING n.*;
END;
$$;
REVOKE ALL ON FUNCTION public.take_due_notifications() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.take_due_notifications() TO service_role;

-- The schedule called the sender without a key, so every call was refused. This is the website's own public key: it
-- opens nothing by itself, and the run it starts only sends what is due.
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule('process-scheduled-notifications', '*/15 * * * *', $job$
      SELECT net.http_post(
        url := 'https://pdarngodvrzehnpvdrii.supabase.co/functions/v1/enhanced-notification-scheduler',
        headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBkYXJuZ29kdnJ6ZWhucHZkcmlpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDc5MTcwMTMsImV4cCI6MjA2MzQ5MzAxM30.wITceUdzqu4MJoiSJ7vPYqH5Lz0ZWj9i14kph6q0T5Y"}'::jsonb,
        body := '{"action": "process_scheduled_notifications"}'::jsonb)
    $job$);
  END IF;
END;
$do$;

-- Plans -------------------------------------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Team management can modify team subscriptions" ON public.team_subscriptions;
CREATE POLICY "A system administrator changes team subscriptions" ON public.team_subscriptions FOR ALL TO authenticated
  USING (public.user_is_global_admin()) WITH CHECK (public.user_is_global_admin());

-- A club's or team's plan is set by a system administrator, never by its own admins. A new one starts on free.
CREATE OR REPLACE FUNCTION public.keep_plan()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR public.user_is_global_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.subscription_type := 'free';
  ELSIF NEW.subscription_type IS DISTINCT FROM OLD.subscription_type THEN
    RAISE EXCEPTION 'plan_not_yours' USING ERRCODE = '42501', DETAIL = 'A plan is changed by Origin Sports';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER keep_plan BEFORE INSERT OR UPDATE OF subscription_type ON public.clubs FOR EACH ROW EXECUTE FUNCTION public.keep_plan();
CREATE TRIGGER keep_plan BEFORE INSERT OR UPDATE OF subscription_type ON public.teams FOR EACH ROW EXECUTE FUNCTION public.keep_plan();

-- These older functions left it to the caller to say where tables are looked up.
ALTER FUNCTION public.fn_check_academy_club_tier() SET search_path TO 'public';
ALTER FUNCTION public.fn_sync_club_teams() SET search_path TO 'public';
ALTER FUNCTION public.generate_club_join_code(text,text) SET search_path TO 'public';
ALTER FUNCTION public.update_training_template_updated_at() SET search_path TO 'public';
ALTER FUNCTION public.update_updated_at_column() SET search_path TO 'public';
