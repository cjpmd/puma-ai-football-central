#!/usr/bin/env bash
# Checks who can read and change what in the academy, on a throwaway Postgres. Needs Postgres 15 or later installed.
#   bash supabase/tests/academy/run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; migrations="$here/../../migrations"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"; [ -n "$bin" ] || bin="$(dirname "$(command -v initdb)")"
dir="$(mktemp -d)"; as=(); if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as=(runuser -u postgres --); fi
cd /; trap '"${as[@]}" "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${as[@]}" "$bin/initdb" -D "$dir/data" -U postgres -A trust >/dev/null
"${as[@]}" "$bin/pg_ctl" -D "$dir/data" -o "-k $dir -p 54329 -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
export PGOPTIONS='-c client_min_messages=warning'
sql() { psql -h "$dir" -p 54329 -U postgres -v ON_ERROR_STOP=1 -q -X "$@"; }
sql -f "$here/base.sql"
sql -f "$migrations/20260505151033_2bebc14f-829f-469f-948e-da690614b87f.sql" -f "$migrations/20260505154652_d55b02ee-2e9f-4045-b7e4-d7c5193f5490.sql"
sql -c 'ALTER TABLE academies ADD COLUMN club_id uuid NOT NULL' -c 'DROP POLICY "Academies viewable by authenticated users" ON academies'
sql -f "$migrations/20260610160000_medical_load_and_integrations_scoped.sql"
# A leftover from the first version, with the open rule it shipped with.
sql -c "CREATE TABLE prospect (id int, name text); ALTER TABLE prospect ENABLE ROW LEVEL SECURITY; CREATE POLICY open ON prospect USING (true); INSERT INTO prospect VALUES (1, 'A child')"
sql -f "$migrations/20261224090000_academy_rebuild.sql"
sql -At -f "$here/access.sql" | grep -v "^$"
sql -f "$migrations/20261225090000_team_trips.sql"
sql -f "$migrations/20270119090000_own_players_on_trips.sql"
sql -At -f "$here/trips.sql" | grep -v "^$"
sql -f "$migrations/20261226090000_academy_care.sql"
sql -At -f "$here/care.sql" | grep -v "^$"
sql -f "$migrations/20261227090000_academy_growing.sql"
sql -At -f "$here/growing.sql" | grep -v "^$"
sql -f "$migrations/20261228090000_child_teams_and_session_care.sql"
sql -At -f "$here/teams.sql" | grep -v "^$"
sql -f "$here/links_before.sql"
# Before the change a stranger could do this. If the first line stops working, the checks after the change prove nothing.
sql -At -c "BEGIN; SELECT t.gives(9, format('INSERT INTO user_players (user_id, player_id, relationship) VALUES (auth.uid(), %L, ''parent'') RETURNING relationship', t.id(301)), 'parent', 'the gap was there'); ROLLBACK" | grep -v "^$" || true
sql -1 -f "$migrations/20261229090000_close_player_access.sql"
sql -At -f "$here/links.sql" | grep -v "^$"
sql -f "$here/details_before.sql"
sql -1 -f "$migrations/20261230090000_player_details.sql"
sql -At -f "$here/details.sql" | grep -v "^$"
sql -f "$here/ratings_before.sql"
sql -1 -f "$migrations/20261231090000_private_ratings.sql"
sql -At -f "$here/ratings.sql" | grep -v "^$"
sql -f "$here/numbers_before.sql"
# Both of these must still show the gap, or the checks after the change prove nothing.
[ "$(sql -At -c "BEGIN; SELECT t.rows(7, 'SELECT 1 FROM event_player_stats', 2, 'the gap was there'); SELECT t.rows(971, 'SELECT 1 FROM fitness_test_result', 1, 'and for a helper'); ROLLBACK" 2>&1 | grep -c -i error || true)" = 0 ]
sql -1 -f "$migrations/20270104090000_own_numbers_only.sql"
sql -1 -f "$migrations/20270104100000_close_season_totals.sql"
sql -At -f "$here/numbers.sql" | grep -v "^$"
sql -1 -f "$migrations/20270105090000_academy_scouting.sql"
sql -At -f "$here/scouting.sql" | grep -v "^$"
sql -1 -f "$migrations/20270106090000_academy_england.sql"
sql -At -f "$here/england.sql" | grep -v "^$"
sql -f "$here/media_before.sql"
sql -1 -f "$migrations/20270107090000_video_numbers_and_nations.sql"
sql -At -f "$here/media.sql" | grep -v "^$"
sql -1 -f "$migrations/20270107100000_analyst_access.sql"
sql -At -f "$here/analyst.sql" | grep -v "^$"
sql -1 -f "$migrations/20270109120000_academy_keeps_an_admin.sql"
sql -At -f "$here/last_admin.sql" | grep -v "^$"
sql -1 -f "$migrations/20270110090000_concerns_numbered_per_academy.sql"
sql -At -f "$here/concern_numbers.sql" | grep -v "^$"
sql -f "$here/photos_before.sql"
# Before the change somebody signed out could list the photos. If this stops working, the checks after it prove nothing.
sql -At -c "SELECT t.gives(0, 'SELECT count(*)::text FROM storage.objects', '3', 'the gap was there')" | grep -v "^$" || true
sql -1 -f "$migrations/20270108090000_photos_not_listed.sql"
sql -At -f "$here/photos.sql" | grep -v "^$"
sql -1 -f "$migrations/20270113090000_lineup_sharing_and_own_warm_up.sql"
sql -At -f "$here/lineup_and_warm_up.sql" | grep -v "^$"
sql -f "$here/hidden_lineups_before.sql"
# Before the change a parent could read a line-up nobody had shown them. If this stops working, the checks after it prove nothing.
[ "$(sql -At -c "BEGIN; SELECT t.rows(52, 'SELECT 1 FROM event_selections', 6, 'the gap was there'); ROLLBACK" 2>&1 | grep -c -i error || true)" = 0 ]
sql -1 -f "$migrations/20270114090000_hidden_lineups_stay_hidden.sql"
sql -At -f "$here/hidden_lineups.sql" | grep -v "^$"
sql -f "$here/curriculum_before.sql"
sql -1 -f "$migrations/20270115090000_curriculum_checks_and_views.sql"
sql -At -f "$here/curriculum.sql" | grep -v "^$"
sql -1 -f "$migrations/20270116090000_head_sees_availability.sql"
sql -At -f "$here/availability.sql" | grep -v "^$"
sql -c 'ALTER TABLE events ADD COLUMN IF NOT EXISTS meeting_time time'
sql -1 -f "$migrations/20270118090000_tactics.sql"
sql -At -f "$here/tactics.sql" | grep -v "^$"
sql -1 -f "$migrations/20270121090000_development_passport.sql"
sql -At -f "$here/passport.sql" | grep -v "^$"
sql -f "$here/weeks_before.sql"
sql -1 -f "$migrations/20270121100000_running_the_week.sql"
sql -At -f "$here/weeks.sql" | grep -v "^$"
sql -f "$here/joining_before.sql"
sql -1 -f "$migrations/20270122090000_joining_form.sql"
sql -At -f "$here/joining.sql" | grep -v "^$"
sql -f "$here/staff_before.sql"
sql -1 -f "$migrations/20270123090000_academy_staff_list.sql"
sql -At -f "$here/staff.sql" | grep -v "^$"
sql -1 -f "$migrations/20270124090000_staff_qualifications.sql"
sql -At -f "$here/qualifications.sql" | grep -v "^$"
sql -1 -f "$migrations/20270125090000_playerdata_connection.sql"
sql -At -f "$here/playerdata.sql" | grep -v "^$"
sql -1 -f "$migrations/20270125100000_demo_tracker_yes.sql"
sql -At -f "$here/demo_yes.sql" | grep -v "^$"
sql -c 'ALTER TABLE events ADD COLUMN IF NOT EXISTS scores jsonb' -c 'ALTER TABLE event_player_stats ADD COLUMN IF NOT EXISTS period_number integer DEFAULT 1'
sql -1 -f "$migrations/20270126090000_performance_and_heat_maps.sql"
sql -At -f "$here/performance.sql" | grep -v "^$"
