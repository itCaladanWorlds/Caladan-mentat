# Brief 40: carrying the product build plan

What Mentat must do so the product build (the "foundations plan", kept in the company's Perforce depot, not in this repository) can be tracked and approved here. This brief depends on the work zone being live (`docs/WORK-ZONE.md`, order of work steps 1 to 3). Nothing in it may be built on the preview layer.

No task names, people or dates from that plan may enter this repository, its seeds, fixtures or tests: use invented data.

## Done (11 Dec 2026)

- Streams and the scope bar (`docs/DATA-MODEL.md`, "Streams"): build work and company work are separated in every view, with a filter for whose work is shown, including agents.

- 12 Dec 2026: the work zone is live in the brain's project and the site is hosted (`docs/DEPLOY.md`). The orchestrator's door exists (`docs/WORK-DOOR.md`, patch 10), and the plan is imported by a generated SQL script kept with the plan, not here.

## To build, in order

1. **Plan import.** The plan is delivered as a file of proposals in this repository's own operation format (`packages/shared/src/ops.ts`): `item.create` with `tmp_` references and an `item` object, then `dep.add`. A proposal holds at most 200 operations, so the file is a list of proposals; `tmp_` references are shared across the whole file and the importer keeps the map from one proposal to the next. Each proposal is applied as one change set in one transaction. Every created item carries `fields.stream = "build"`; agent tasks carry `fields.owner_key = "agent"`; the plan's own task id is in `fields.plan_id` and is the stable handle for later updates. Applying the same file twice changes nothing.
2. **Saved views** shipped with the import: Build, my approvals; Build, my tasks; Build, agents (grouped by `fields.lead`); Company, mine.
3. **Events in.** Version-control changes, code-review state and build results arrive as events matched to an item by its key in the change description. Events are stored and shown on the item; they never edit an item directly.
4. **The orchestrator's door.** A bot key with scope `build` only: list items in `todo` whose dependencies are done; post run updates (state, change number, links, verdicts, usage). It cannot read or write `company` items.
5. **Approvals.** The approval of record lives in the code-review tool, not here. Mentat's approve action calls that tool as the signed-in founder; it can batch routine changes and must show the auditor's summary for the others one at a time.
6. **Clean-up of items generated from the brain.** One proposal listing each such item with a suggested action (keep, merge, archive), accepted in parts by a founder. Nothing is archived without acceptance.
7. **Reconciliation.** A nightly comparison of item states with the orchestrator's own record; differences are reported, not silently fixed.

## Done when

- The import applied to a copy of the database creates every item and dependency once, in the `build` stream.
- With plan and brain items loaded, each saved view shows only its stream, and the orchestrator's key cannot see a `company` item.
- A review approved outside Mentat shows as approved here within a minute.
