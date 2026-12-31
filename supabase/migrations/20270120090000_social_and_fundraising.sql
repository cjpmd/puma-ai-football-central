-- Social and fundraising events: what it costs, where to pay or donate, and for a fundraiser what it is for, how much is
-- wanted and how much came in. Origin only shows the link; no money passes through it.
ALTER TABLE public.events
  ADD COLUMN cost text CHECK (char_length(btrim(cost)) BETWEEN 1 AND 80),
  -- Opened by families, so only a secure web address will do.
  ADD COLUMN pay_link text CHECK (pay_link ~ '^https://[^[:space:]]+$' AND char_length(pay_link) <= 500),
  ADD COLUMN raising_for text CHECK (char_length(btrim(raising_for)) BETWEEN 1 AND 120),
  ADD COLUMN raise_target numeric(9, 2) CHECK (raise_target > 0),
  ADD COLUMN raise_total numeric(9, 2) CHECK (raise_total >= 0);

-- A fundraiser is not a game: calling a player up to one needs no playing-down agreement, and an academy can list one.
DO $do$
DECLARE f record; v_new text; v_changed int := 0;
BEGIN
  FOR f IN SELECT oid, pg_get_functiondef(oid) AS body FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname IN ('call_up', 'answer_call_up', 'call_up_choices', 'add_academy_fixtures')
  LOOP
    v_new := replace(replace(f.body, $$('training', 'social', 'trip')$$, $$('training', 'social', 'fundraising', 'trip')$$), $$'festival', 'social')$$, $$'festival', 'social', 'fundraising')$$);
    IF v_new <> f.body THEN EXECUTE v_new; v_changed := v_changed + 1; END IF;
  END LOOP;
  IF v_changed <> 4 THEN RAISE EXCEPTION 'expected to change 4 functions, changed %', v_changed; END IF;
END $do$;
