-- A drill can carry a drawing: the pitch, who and what is on it, and the moves. Whoever can read the drill can read its
-- drawing, and only the person who made the drill can change it, by the rules the table already has.
-- Apply this before publishing the website: the drill library asks for the column.
ALTER TABLE public.drills ADD COLUMN IF NOT EXISTS board jsonb;
ALTER TABLE public.drills DROP CONSTRAINT IF EXISTS drills_board_is_small_object;
ALTER TABLE public.drills ADD CONSTRAINT drills_board_is_small_object
  CHECK (board IS NULL OR (jsonb_typeof(board) = 'object' AND length(board::text) <= 200000));
COMMENT ON COLUMN public.drills.board IS 'Drawing and moves, as DrillBoard in src/lib/drill-board.ts. Shirt numbers only, never names.';
