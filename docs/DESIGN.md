# Mentat: design

## Feel

Calm, fast, dense enough to work in. It should feel like the control room's sibling: same typeface, colours, radii and motion. The difference from Monday should be obvious in the first minute: no grid of coloured cells to fill in, no board to set up. You open it and it already knows what you should look at.

## Calm and card-first

Asked for by the founders (25 Nov 2026): a hybrid with Trello's look, because cards are easier to take in than a dense grid, especially for people with ADHD or autism. This shapes every view and wins over density where the two disagree.

- **Cards before rows.** Work opens on the board by default; the list is one click away and remembered per browser. A card shows, top to bottom: a workstream label (a colour strip and the word), a done check, the title, the group it sits in, then chips for state and dates, effort, and the owner.
- **One thing at a time.** Today shows at most three tasks under "Focus now", the first one highlighted, before anything else. Everything else is shorter and quieter below it.
- **Finishing feels good and is safe.** A large round check on every task finishes it in one press, with "Done. Nice." and an Undo. Every change that moves or removes something offers Undo; nothing is deleted.
- **Same place, same meaning.** Controls stay where they were; a colour always means the same workstream or person; status is always a word and a shape.
- **Plain words and visible progress.** "Waiting on Outside counsel", "Due 15 Dec", "3d of work". Checklists ("Steps") show a progress bar. No jargon, no unexplained icons.
- **Low friction to add.** "+ Add a card" at the bottom of every column, "Break it into steps" in every task, "Add something for me" on Today. Enter adds and keeps the box open for the next one; Escape closes.
- **Calm surfaces.** Generous padding, rounded cards, no animation that loops, nothing that flashes for attention. Reduced motion is respected everywhere.

## Visual language

Start from the control room. Its design rules (`control-room/README.md`, "Design rules") apply here unchanged, including the Unslop audit, colour only where it means something, one easing and three durations, and no decorative gradients, glows or emoji.

- **Tokens.** Copy the values from `control-room/css/base.css` into `web/src/styles/tokens.css` as CSS variables, light and dark, and map Tailwind's theme to them. Same names (`--bg`, `--surface`, `--ink`, `--accent`, `--eug`, `--alex`, `--good`, `--warn`, `--bad`, `--sp-*`, `--r-*`, `--ease`, `--d1..3`). Components use tokens, never raw values.
- **Type.** Manrope, the same scale (12, 13, 14, 16, 20, 30), weights 400 to 600, sentence case, tabular figures on every number and date.
- **People.** Founders keep gold and violet. Other members get a colour from the series palette.
- **Status.** A word and a shape, never colour alone. `good`, `warn` and `bad` appear only for schedule state: on track, at risk, late.
- **Density.** Cards are the default ("Calm and card-first"). List rows are 40 px. One level of card, no cards inside cards.
- **Shared shell.** The app mark, top bar, left rail and sign-in card follow the control room README's "Shared shell" rules, the same as Irulan. The mark is `AppMark` in `web/src/components/bits.tsx` and `web/public/favicon.svg`; keep the two drawings identical.
- **Colour heads a group.** Board columns carry a strip in the colour of their status, person or workstream; roadmap objectives carry their workstream's dot.
- **Light and dark** from the start, following the system, with a manual switch.

## Layout

A slim left rail (Today, Roadmap, Work, Proposals with a count, saved views, Settings), a main area, and a right drawer for the open item. One command bar reachable from anywhere. On a phone: bottom tabs for Today, Work and Roadmap, the drawer becomes a full sheet, capture is one tap.

## Views

**Today** (home). In order, and each section hidden when empty:
- *Decide*: proposals waiting for you, each one line with Accept, Review, Reject.
- *Do*: your tasks due or scheduled today, ordered by slack (least first), with the objective each serves.
- *At risk*: objectives whose state changed since yesterday, with the one reason.
- *Waiting*: things you are waiting on, with how long.
- *Done automatically*: what agents applied in the last day, each with Undo.

Founders also see brain-mirrored steps in *Do*, marked with a small brain mark.

**Roadmap.** A timeline, the product's centrepiece.
- Rows grouped by objective (or by person, or workstream). Bars for tasks, diamonds for milestones, a flag for each objective's target.
- Each bar shows planned span; slack is drawn as a thin tail to the latest end. Critical path bars carry a solid edge. Late is `bad`, at risk is `warn`, with an icon.
- Dependency arrows on hover and for the selected item, not all at once.
- **Drag the flag.** While dragging, the engine re-runs each frame: the old schedule stays as ghost bars, the new one draws live, and a side panel lists what changes (tasks now late, who is over capacity, margin before and after). Release to see Confirm, Find a way (runs the fix agent and offers up to three scenarios as tabs), or Cancel.
- Dragging a task bar pins it and shows the same preview. Pins show a small pin; unpin returns it to the engine.
- Scenario tabs along the top: Current, plus any open scenarios; switching animates bars to their new positions.
- A capacity strip under the timeline: one row per person, weeks shaded by load against capacity.
- Zoom from weeks to quarters. Today is a vertical line.

**Work.** One set of items with a switch between Board (default) and List, driven by the same filter bar.
- *Board*: Trello-style columns by status, person or objective. Drag a card to another column to change that field. Group headings (tasks that only hold steps) are not cards; their steps are, labelled "in <group>". Done shows the last 14 days. When the columns are statuses, a last column, Dropped, holds work that was decided against (nothing is deleted); it is hidden in the other groupings.
- *List*: an indented tree, inline editing, group by any field, columns chosen per view. Dates shown are the engine's, greyed to show they are computed; a pinned or hard date is solid.
- Filters are chips (assignee, status, objective, workstream, state, text). Any combination can be saved as a view.

**Objective page.** The outcome and why; target against projected date with the margin in days; a small line of projected date over time; the critical path as a short list; open problems (no owner, no estimate, blocked); a hand-written or agent-drafted status update. One button: Re-plan.

**Item drawer.** Title, status, owner, estimate, the computed dates with their reason ("starts 12 Jan: after MNT-41, and Alex is full until then"), parent, dependencies, description, links, comments and activity. A row of agent actions: Split, Estimate, Find blockers.

**Proposals.** A change set as a readable diff: created items as an indented list, edits as before and after, and the engine's impact on top (objective margins, who gains load). Tick boxes per operation, Accept selected, Reject. For plans, a Preview on roadmap button shows it as ghost bars.

**Command bar** (`Cmd K`). Type to jump to anything or run an action; anything that is not a match is sent to the command agent on Enter. `C` opens capture: a single text box that takes a sentence, a paragraph or pasted meeting notes.

**Settings.** Members and invites, spaces, autonomy per kind of change, working days and holidays, agent spend this month, bot keys.

## Interaction rules

- **Optimistic.** Every edit shows at once; a failure rolls back with a one-line reason.
- **Keyboard first.** Every action in the list and drawer has a key; `?` shows them. Arrow keys move, `Enter` opens, `Space` previews, `S` status, `A` assign, `E` estimate, `D` date, `X` select.
- **Speed budgets.** First load under 2 s on a laptop; any click answered in under 100 ms; a drag never drops below 50 frames a second at 300 visible items.
- **States.** Loading (skeleton rows, the one allowed shimmer), empty (one sentence and one action), error (what failed, what to do), long titles truncated with the full text on hover.
- **Motion** explains change: a bar sliding to its new date, a number counting to its new value, a drawer opening. Nothing loops. All of it off under reduced motion.
- **Undo** (`Cmd Z`) for the last change, including an accepted change set.
- **Agents are visible.** A running agent shows its progress lines as it works. Anything an agent wrote carries its name. Nothing changes silently.

## Accessibility

Semantic elements, labelled inputs, visible focus, full keyboard access including the board and the roadmap (arrow keys move a selected bar by a day, with the same preview), contrast checked in both themes, status never by colour alone.

## Checking a visual change

Open it in the browser pane with seeded data; screenshot at about 375, 768 and 1440 wide, light and dark; read the console; click through the changed flow. Compare with the control room side by side: they should look related.
