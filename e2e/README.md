# End to end tests

Playwright journeys through the website and the phone app's requests: joining, a season for a team, an academy, every page at computer and phone size, who may see what, and the website's forms.

**Never run these against the live site.** They make people, clubs and concerns, and the configuration refuses any address that isn't on this machine. They need a copy of the live database's *structure*, with no people in it, behind PostgREST on port 54331, a stand-in for sign-in on port 54321, and the site on port 8090. `supabase/migrations` can't build that copy alone: 25 of the live tables were made before migrations were kept, so the structure is read from the live project.

`01` to `17` run in order, one at a time: later journeys use what earlier ones made.

- `09` calls the real server functions with the outside services (push, email, weather, AI, YouTube) stood in for. It needs a function host on port 54400 behind the sign-in stand-in, and is skipped without one.
- `10` draws, saves, copies and undoes drills against the database.
- `11` keeps faults found by pressing every button from coming back.
- `12` checks names, contrast and keyboard use. The first part needs axe-core (`AXE=/path/to/axe.min.js`) and is skipped without it.
- `13` follows video links, tracker files and a family's permission, from switching them on to changing a mind.
- `14` follows scouting and trials by Scotland's and England's rules, and walks every academy screen on England's.
- `15` makes an academy's teams, pastes in a season, calls a player up to another squad and moves everyone up at the end of the year.
- `16` presses each way in on the front page and checks it is still remembered after signing up, once, on another device.
- `17` checks who is greeted by the opening animation, and that a press or a key skips it.
