# Brief 00: foundation

**Status (25 Nov 2026):** built. Unverified until Docker is installed: `supabase start`, `db reset` with the auth rows in the seed, and email-code sign-in against local Supabase.

**Model:** integrating session (Fable or Opus). **Runs:** alone, first.

## Goal

A walking skeleton that every later workstream builds on: the repository installs, the local database starts with seeded data, a person signs in and sees a list of items read from the database. And the contracts (shared types, base schema, design tokens) exist so three agents can then work in parallel without colliding.

## Where

`/Users/odin/Git/caladan-mentat`, whole repository. Read `docs/DATA-MODEL.md`, `docs/SCHEDULER.md` (interface section) and `docs/DESIGN.md` (visual language) before writing code. For tokens, read `"/Users/odin/Git/Caladan Brain /control-room/css/base.css"` (trailing space in the folder name; read only, copy values, change nothing there).

## Build

1. **Toolchain.** npm workspaces (`web`, `packages/shared`, `packages/engine`). TypeScript strict. ESLint, Prettier, Vitest. Root scripts: `dev`, `build`, `typecheck`, `lint`, `test`. Check each library's installed version and docs before using its API. `.claude/launch.json` so the dev server starts through the browser pane.
2. **`packages/shared`.** Types and runtime validators for: `Item`, `Dep`, `Member`, `Status`, every operation in DATA-MODEL "Operations", `ChangeSet`, and the engine's `Input`, `Output`, `Diff` exactly as in SCHEDULER.md. Export `applyOps(input, ops)` as a typed stub with tests marked todo. No Node-only APIs.
3. **`packages/engine`.** The exported signatures of `schedule` and `diff` with a placeholder that places tasks end to end by dependency only, so the web app has something to call. One passing test.
4. **Supabase.** `npx supabase init`. One migration creating `members`, `spaces`, `space_members`, `workstreams`, `items` and `deps` (brief 10 adds every other table), the helpers `private.me()`, `my_role()`, `is_founder()`, `my_spaces()`, and `claim_membership()`, with row level security on and the simple founder/member rules. If Docker is missing, test the SQL in PGlite and say that local Supabase is unverified.
5. **Seed.** `supabase/seed.sql` with invented data: two founders and two members, spaces `company` and `tech`, five workstreams, three objectives with dates, about sixty tasks and milestones with estimates, owners and dependencies, in mixed states. Invented names and companies only.
6. **Web shell.** Vite + React + Tailwind mapped to the tokens, light and dark. Sign-in by email code against local Supabase (the local mail catcher), `shouldCreateUser: false`. Left rail with the routes from DESIGN.md as empty pages. A Work page listing seeded items (key, title, status, owner) from the database through TanStack Query.
7. **Docs.** Fill in `CLAUDE.md` "Run" with the real commands and URLs.

## Done

- Fresh clone: `npm install`, `npx supabase start`, `npx supabase db reset`, `npm run dev`, sign in as a seeded founder, see the list. As a seeded member, founders-only items are absent.
- `npm run typecheck`, `lint`, `test` pass.
- Screenshot of the list at 375 and 1440 wide, light and dark, console clean.

## Report

Commands that work, files created (by folder), versions installed, anything in the docs that turned out wrong and what you changed, what is not verified.

## Limits

No commit until a founder asks. No hosted Supabase project, no deploy. Do not build features beyond the list; later briefs own them.
