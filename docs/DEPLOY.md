# Going live: Mentat as a private website

Same shape as the control room: a static site anyone can load, which shows nothing until a person in `work.people` signs in. The data stays in the brain's Supabase project; the site holds none.

State (12 Dec 2026): the code is ready and builds; nothing below has been done on the live project yet.

## What the hosted site does

- Reads and writes the `work` schema of the brain's project directly (`web/src/lib/supabase.ts`), under the database's access rules.
- Sign-in by emailed link (a typed code also works where the email shows one). Sign-ups are off: only an address already in Supabase Auth and in `work.people` gets in.
- Re-reads the workspace every 30 seconds and on focus. Live updates wait for the work tables to be added to the realtime publication.
- Ask Mentat is hidden: the agent still runs only in the dev server (`docs/STATION.md`).
- Not built yet on the hosted site: proposals stored in the database, the policy page, the server-side schedule, the knowledge links in the drawer (review steps 6, 8, 9, 11).

## Steps, in order

1. **Rehearse patch 7 on today's data** (`patch-7-work-zone.sql` in the brain's `supabase/` folder). Done 12 Dec 2026 on an in-process copy built from the schema, patches 1 to 6, 8 and 9 and that night's records: applied cleanly, twice; 94 items and 122 links created; 89 of 3,021 records gained `next.itemId` and nothing else in any record changed; `brain_todo` returned the same content before and after (the order of equally scored pipeline moves can differ); a founder reads and writes the work zone, a signed-in stranger reads nothing, an anonymous caller is refused. Rehearse again on the day if the brain's schema has changed since.
2. **A founder says go, then patch 7 is run on the live project.** It cannot be undone as one step. Known edge: Grok's undo of its own earlier change to one of the touched records will refuse.
3. **Supabase dashboard, by a founder:**
   - Project Settings, API, Exposed schemas: add `work`.
   - Authentication, URL Configuration, Redirect URLs: add the site's address (below) with `/**`.
   - Authentication, Providers, Email: confirm sign-ups are off.
4. **GitHub Pages, by a founder** (as for the control room): repository Settings, Pages, Source: GitHub Actions. On a free GitHub account Pages needs the repository to be public (it holds no data and no secrets; `web/.env.production` has only the project URL and the publishable key, both public by design). `.github/workflows/pages.yml` then builds and publishes on every push to main. The address is `https://itcaladanworlds.github.io/Caladan-mentat/`; it goes into step 3.
5. **Check:** open the site, sign in, see the brain's open steps under Company; add an objective in Tech with stream Build; tick a step done and see it in the control room.

## Adding a person later

Add their address in Supabase Auth (invite) and a row in `work.people`. Founders must also be in `public.members`; nobody else ever is. Bots never get a sign-in: each gets its own key (`docs/LATER.md`).
