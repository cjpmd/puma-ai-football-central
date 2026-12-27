-- Step two, after the website that reads season totals through player_details is published. Before that, player screens would be refused.
REVOKE SELECT (match_stats) ON public.players FROM authenticated;
