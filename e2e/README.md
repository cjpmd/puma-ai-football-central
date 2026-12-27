# End to end tests

Playwright journeys through the website and the phone app's requests: joining, a season for a team, an academy, every page at computer and phone size, who may see what, and the website's forms.

**Never run these against the live site.** They make people, clubs and concerns, and the configuration refuses any address that isn't on this machine. They need a copy of the live database's *structure*, with no people in it, behind PostgREST on port 54331, a stand-in for sign-in on port 54321, and the site on port 8090. `supabase/migrations` can't build that copy alone: 25 of the live tables were made before migrations were kept, so the structure is read from the live project.

`01` to `08` run in order, one at a time: later journeys use what earlier ones made.
