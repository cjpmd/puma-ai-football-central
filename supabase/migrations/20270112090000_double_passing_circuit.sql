-- Adds "Double passing circuit" to the drill library, as written in src/lib/drill-starters.ts. Owned by nobody, like the others.

do $migration$
declare
  -- The same short form as in 20270111090000_drill_library_filled.sql.
  library jsonb := $d$[
["Double passing circuit","Ages 13 to adult",15,"Quick one-touch passing through a box of four midfielders, with everyone moving at once.","48 × 34 m. The same five stations on each side, turned to face each other: a start, two in the middle, one out wide by a mannequin and one at the far end.\n12 players: one on each station and a spare at both starts. One ball on each side.","Start both balls together.\nPlay a one-two with the middle player, then pass wide.\nThe wide player plays inside, runs round the mannequin and gets it back.\nPass to the far end, inside to the last player, then across to the other start.\nMove on one station after your part. The last player joins the line at the other start.",["Check away from the ball first, then come to meet it.","Be side-on, so you can see the next pass before the ball comes.","One touch, along the ground, to the foot they'll play with next.","Keep both balls at the same speed. If one side is ahead, wait at the start."],["Easier: two touches, or only one ball until the pattern is learned.","Harder: weaker foot only, or race the other side to three laps.","Game-like: replace the mannequins with defenders who can step in.","Smaller group: 6 players on one side, with the last pass going back to the start."],["2 balls","8 cones","2 mannequins","Spare balls at both starts"],["Building up","Passing"],[48,34,"none"],[["g0","cone",33.8,31.8,{"colour":"#dc2626"}],["g1","cone",14.2,2.2,{"colour":"#facc15"}],["g2","cone",30.4,18.6,{"colour":"#dc2626"}],["g3","cone",17.6,15.4,{"colour":"#facc15"}],["g4","cone",37.6,4.2,{"colour":"#dc2626"}],["g5","cone",10.4,29.8,{"colour":"#facc15"}],["g6","cone",32,14.6,{"colour":"#dc2626"}],["g7","cone",16,19.4,{"colour":"#facc15"}],["g8","mannequin",43.6,15],["g9","mannequin",4.4,19],["a1",0,1,31,31],["a2",0,2,33,18],["a3",0,3,46.6,14],["a4",0,4,37,1],["a5",0,5,29,14],["a6",0,6,28,33],["a7",0,7,17,3],["a8",0,8,15,16],["a9",0,9,1.4,20],["a10",0,10,11,33],["a11",0,11,19,20],["a12",0,12,20,1],["o1","ball",31,31,{"on":"a1"}],["o2","ball",17,3,{"on":"a7"}]],[[1,"1 and 7 pass to the middle player, who checks away first, then comes to meet it.",{"a2":[31,21],"a8":[17,13],"o1":[31,21,"a2"],"o2":[17,13,"a8"]}],[1.3,"Straight back, first time, as 1 and 7 move off at an angle.",{"a1":[35.5,27],"a7":[12.5,7],"o1":[35.5,27,"a1"],"o2":[12.5,7,"a7"]}],[1.1,"Out to the wide player, who comes short of the mannequin.",{"a3":[45,18],"a9":[3,16],"o1":[45,18,"a3"],"o2":[3,16,"a9"]}],[1.3,"Inside again to the middle player, who has turned to help.",{"a2":[36.5,18],"a8":[11.5,16],"o1":[36.5,18,"a2"],"o2":[11.5,16,"a8"]}],[1.9,"Round the outside of the mannequin to get it back.",{"a3":[40.8,10.4,-2.4],"a1":[33,18],"a9":[7.2,23.6,-2.4],"a7":[15,16],"o1":[40.8,10.4,"a3"],"o2":[7.2,23.6,"a9"]}],[1.2,"On to the player at the far end.",{"a4":[34.5,3],"a2":[42,19],"a10":[13.5,31],"a8":[6,15],"o1":[34.5,3,"a4"],"o2":[13.5,31,"a10"]}],[1.4,"Set it inside to the last player in the box.",{"a5":[31,12],"a3":[39.5,6],"a2":[46.6,14],"a6":[31,31],"a11":[17,22],"a9":[8.5,28],"a8":[1.4,20],"a12":[17,3],"o1":[31,12,"a5"],"o2":[17,22,"a11"]}],[1.8,"Across to the other start, where the next player is waiting.",{"a5":[24.5,6],"a4":[32,7.5],"a3":[37,1],"a11":[23.5,28],"a10":[16,26.5],"a9":[11,33],"o1":[17,3,"a12"],"o2":[31,31,"a6"]}],[1.5,"Everyone has moved on one place. Go again.",{"a5":[20,1],"a4":[29,14],"a11":[28,33],"a10":[19,20]}]]]
]$d$;
  one jsonb;
  board jsonb;
  drill uuid;
begin
  for one in select value from jsonb_array_elements(library) loop
    select jsonb_build_object(
      'v', 1,
      'pitch', jsonb_build_object('w', one->10->0, 'h', one->10->1, 'lines', one->10->2, 'grid', false),
      'teams', '["#2563eb","#dc2626","#facc15","#16a34a"]'::jsonb,
      'items', (
        select jsonb_agg(case
          when jsonb_typeof(i->1) = 'number' then jsonb_build_object('id', i->0, 'kind', 'player', 'team', i->1, 'number', i->2, 'x', i->3, 'y', i->4)
          else jsonb_build_object('id', i->0, 'kind', i->1, 'x', i->2, 'y', i->3) || coalesce(i->4, '{}')
        end order by n)
        from jsonb_array_elements(one->11) with ordinality as items(i, n)),
      'steps', (
        select jsonb_agg(jsonb_build_object('id', 's' || n, 'seconds', s->0, 'note', s->1, 'moves', (
          select jsonb_object_agg(key, jsonb_build_object('x', value->0, 'y', value->1) || case jsonb_typeof(value->2)
            when 'string' then jsonb_build_object('on', value->2)
            when 'number' then jsonb_build_object('bend', value->2)
            else '{}' end)
          from jsonb_each(s->2))) order by n)
        from jsonb_array_elements(one->12) with ordinality as steps(s, n))
    ) into board;

    insert into public.drills as d (name, age_group, duration_minutes, description, practice_design, how_to_play, coach_tips, variations, equipment, board, is_public, source)
    values (
      one->>0, one->>1, (one->>2)::int, one->>3, one->>4, one->>5,
      array(select jsonb_array_elements_text(one->6)), array(select jsonb_array_elements_text(one->7)), array(select jsonb_array_elements_text(one->8)),
      board, true, 'origin')
    on conflict (name) where created_by is null and source = 'origin' do update set
      age_group = excluded.age_group, duration_minutes = excluded.duration_minutes, description = excluded.description,
      practice_design = excluded.practice_design, how_to_play = excluded.how_to_play, coach_tips = excluded.coach_tips,
      variations = excluded.variations, equipment = excluded.equipment, board = excluded.board, updated_at = now()
    returning d.id into drill;

    insert into public.drill_tag_assignments (drill_id, tag_id)
    select drill, t.id from public.drill_tags t where t.name in (select jsonb_array_elements_text(one->9))
    on conflict do nothing;
  end loop;
end
$migration$;
