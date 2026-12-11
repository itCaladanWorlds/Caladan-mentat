# Decided for later

Things agreed and deliberately postponed. Each says what triggers it.

## Supabase branching for the work zone (noted 12 Dec 2026)

**Decision:** when Mentat's tables are created, they go in as a migration in the brain's repository on a branch, using Supabase branching: a branch gets a throwaway copy of the database to build and test on, and merging the branch applies the migration to the live brain. The merge is a founder's click, never automatic, because it changes live company data.

**Why not now:** for the moment only Eugenio and agents use Mentat, so a shared database and sign-in for a second person are not needed yet.

**What it needs when the time comes:**
1. The Caladan Supabase organisation on a paid plan (branching is not on the free plan as far as we know; check current pricing then).
2. A baseline migration in the brain repository that describes the brain as it is now. The brain's earlier patches were run by hand, so Supabase has no record of them (its migration list is empty); without a baseline, a branch would start from an empty database instead of a copy of the brain.
3. Then `patch-7-work-zone.sql` (already written and tested on a local copy) as the next migration, followed by the review's steps 2 to 4 (`docs/WORK-ZONE.md`, "Order of work").

**Trigger:** a second person needs Mentat (Alex, or a first hire), or the build plan's import (brief 40) needs a real database.

## Accounts

- People sign in with an email code: Eugenio now; Alex as a founder when wanted.
- Agents never get user accounts. Each gets its own key with a fixed scope (the build orchestrator: `build` items only), revocable on its own and named in the change log (review block F).
