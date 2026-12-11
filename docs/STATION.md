# The station: background agents without token billing

Written 25 November 2026, after [REVIEW-2026-11-25.md](REVIEW-2026-11-25.md) and [WORK-ZONE.md](WORK-ZONE.md). It answers: who does the work when nobody is typing, what it runs on, and how it is set up with the least change to what the founders already have.

## The picture

Three layers. They are separate on purpose, so any one can be swapped.

| Layer | What it is | Today | Target |
| --- | --- | --- | --- |
| **Walkie-talkies** | How a person talks to the system | Grok on the phone | Grok, Claude's app, Mentat's own screen (installable on a phone). Interchangeable; each person uses what they like. |
| **The station** | Small agents that work on their own | Grok, woken by a Google script | Several agents: Grok as now, plus Claude scheduled tasks. Event capture needs no AI. |
| **The shared memory** | Where facts live | The brain | The brain, with the work zone |

Not a pyramid: nothing passes *through* an agent to reach another. Every agent and every screen reads and writes the shared memory directly, so they agree without telling each other anything.

## Constraints (founders, 25 Nov 2026)

- **No token billing for now.** Everything runs on subscriptions the founders already pay for (Grok, Claude). Pay-per-token comes in when the team grows; section 8 says what changes then.
- **Minimal change** to the current setup. Keep Grok as the main walkie-talkie and keep its wake script.
- **Several agents, not one.**

## 1. What exists and is kept

- **The wake script** (`grok-wake.gs`, one per founder, in their Google account, free). Every 10 minutes it checks Gmail and Calendar and, when there is a reason (new mail, a meeting soon, a meeting just ended), calls Grok's routine with that reason. It holds no secrets beyond the routine's address.
- **Grok's routines**: email and calendar triage on each wake, call preparation 30 to 60 minutes before outside calls, Saturday upkeep.
- **Connectors**: Grok and Claude both have Gmail, Calendar, Drive and Granola connected.
- **The brain's API**: `brain_*` functions over HTTPS with a key per bot.

## 2. The one real gap: no record of what arrived

Today an email or meeting reaches the brain only if a wake fires and Grok chooses to write something. If either fails, there is no trace that the event existed. That is the main way things get lost.

**Fix: an event list in the brain, written before any AI is involved.**

- A table `events`: `source` (`gmail`, `calendar`, `granola`, `github`, `drive`, `chat`), `external_id` (the id at the source), `at`, `who` (whose account), `title` (subject or meeting title only, never bodies), `url`, `status` (`new`, `claimed`, `done`, `ignored`), `claimed_by`, `claimed_at`, `outcome` (what it produced, or why it was ignored).
- `source` + `external_id` is unique, so the same email logged twice is one row.
- Functions: `brain_event(key, …)` to log one; `brain_events(key, status, lim)` to list; `brain_event_claim(key, ids)` so two agents never process the same event; `brain_event_done(key, id, outcome)`.

**The wake script gains one call.** Before waking Grok, it logs each thread or meeting it found with `brain_event`. One `UrlFetchApp` request, no AI, no cost. From then on "was anything lost?" is a query: every event is `done` or `ignored` with a reason, or it is still waiting and visibly so.

## 3. The agents

Each is small, has one job, and works from the event list or a schedule. Grok keeps the jobs it already does well.

| Agent | Runs on | Woken by | Job |
| --- | --- | --- | --- |
| **Capture** | Google Apps Script (no AI) | Every 10 minutes, as today | Log new mail and calendar events to the event list; wake Grok |
| **Triage and prep** | Grok (subscription) | The wake script, as today | Claim the new events; write touchpoints and proposed promises and decisions; prepare call briefs; mark each event done with what it produced |
| **Sweep** | Claude scheduled task (subscription) | Hourly | Process any event still `new` after 30 minutes (Grok missed it or was busy). Also list new Granola notes and recent Drive documents through its connectors and log them as events, so neither needs a webhook or a paid API plan |
| **Work extractor** | Claude scheduled task | Hourly, after Sweep (or the same run) | Turn new facts into proposed work in the work zone: tasks under the right objective, with owner and effort, linked to the event they came from |
| **Keeper** | Claude scheduled task | Nightly | Duplicates, steps nobody owns, promises with no step, objectives with no target, events stuck in `claimed`. Plain queries find them; the model only writes the proposals |
| **Pulse** | Claude scheduled task | Each weekday morning, per founder | What needs attention today, in at most twelve lines, written to a place Mentat's Today and Grok both read. Silent when nothing qualifies |
| **Planner** | Claude scheduled task, fired on demand | A request row (section 5) | Plan or re-plan an objective; returns a change set |
| **Code** | Claude scheduled task, GitHub trigger | A pull request or release | Link the change to its task by key; move the task; log the event |

Two workers (Grok and Sweep) can process events, which is the point: neither is a single point of failure. The claim function keeps them off each other's work.

## 4. How Claude's scheduled tasks reach the brain

Verified against the Claude Code docs on 25 Nov 2026 (links in section 9):

- A scheduled task is a saved prompt run as a cloud session on Anthropic's servers, laptop closed. It uses the account's connectors and draws on the subscription's usage, not token billing.
- Triggers: a schedule (hourly at most), an API call (up to 30 an hour per task, 100 per account), or GitHub events.
- It may call outside addresses that are allowed in its environment. Add the brain's Supabase address to the allowed list, and store the bot key as a **network secret**, which attaches it to requests for that address so the key never sits inside the session.
- Each task gets its own brain key (`station_sweep`, `station_keeper`, …) so the change log says which agent did what. Keys are added with a small patch, hash only, like `patch-5-alex-key.sql`.
- Each task's prompt is short: its job, the functions it may call, the limits (never contact anyone, never delete, propose rather than change work). The shared rules stay in `GROK.md` and the playbook, which the tasks read from the public control-room repository.

Limits to design around:

- **Hourly at most.** Anything that must be faster than an hour is Grok's job (it is woken within 10 minutes) or is fired by an API call.
- **Fires are capped and not queued; usage limits reject runs.** Harmless here: the event list is the queue. A rejected run means later, never lost.
- **One model per task.** Check in the task's settings whether a small model can be chosen for Sweep and Pulse; if so, use it.

## 5. Asking from inside Mentat, without tokens

Today "Ask Mentat" calls the Claude API with a key on the dev server. **That is token billing**, a few cents a request. It is fine for trying things, and should not be the product path under the no-tokens rule.

Replacement:

1. Ask Mentat writes a row to `work.requests` (who, what they asked, which item they were looking at, `new`).
2. It fires the Planner task through its API trigger. The trigger's token is a secret, so the call is made by a tiny database function, never the browser.
3. The Planner reads the request and the relevant work, and writes a change set (a proposal) linked to the request.
4. Mentat, which is watching the work zone live, shows "Mentat is working on it", then the proposal, usually within a minute or two.

Slower than a direct API call, free at the margin, and the same route works from Grok ("plan the seed round" becomes a request row) and from any other bot.

## 6. Walkie-talkies

- **Grok**: unchanged. Its instructions gain the event functions and, later, the work functions.
- **Claude's app** (phone or desktop): the same functions through the same keys. Useful for whoever prefers it, and for new hires.
- **Mentat on the phone**: installed to the home screen as a web app, with capture, voice input and notifications. No app-store build and nothing to sideload.

Every one of them asks the same memory, so they give the same answer.

## 7. Where each kind of thing lives

One home per fact; everything else points to it.

| Kind | Home | What the brain keeps |
| --- | --- | --- |
| People, relationships, promises, decisions, goals | Brain (knowledge zone) | The fact |
| Objectives, tasks, steps, schedule, proposals, requests | Brain (work zone) | The fact |
| What arrived and what was done about it | Brain (event list) | The fact |
| Documents | Google Drive | Link, short summary, what it relates to |
| Meeting transcripts | Granola | Link, decisions and action items |
| Emails | Gmail | Subject, people, link |
| Code | GitHub | Link, and the task it belongs to |

## 8. When the team grows

What changes when token billing is introduced, and what does not:

- **Unchanged**: the event list, the shared memory, the agents' jobs and prompts, the walkie-talkies.
- **Changed**: where the shared agents run. Sweep, Work extractor, Keeper and Planner move from a founder's subscription to server functions with an API key, small model for sorting and top model for planning. `packages/agent` is already written for that. Ask Mentat becomes instant again.
- **Why then**: the subscription terms are written for a person's own use. A founder's seat running a backend the whole team depends on is the case Anthropic steers to API keys. Each team member's personal tasks stay on their own seat. Get this in writing from Anthropic before the first hire relies on it.

## 9. To verify before relying on it

- Grok: that a routine can call the new event functions (it already calls `brain_*`, so expected yes) and can be told to claim events before working.
- Claude scheduled tasks: whether a small model is selectable; how long a run may last; how much of a founder's weekly usage an hourly task consumes (measure for a week before adding more).
- That a database function can call the task's API trigger (it needs outbound HTTPS from Supabase, which `pg_net` provides).
- The terms question in section 8.

Sources: [scheduled tasks](https://code.claude.com/docs/en/routines), [cloud environments and secrets](https://code.claude.com/docs/en/cloud-environments), [API trigger](https://platform.claude.com/docs/en/api/claude-code/routines-fire), [using a plan with the Agent SDK](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-plan), [legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

## 10. Build order

**Status (25 Nov 2026):** steps 1 and 2 are written and tested, not yet live. Patch 8 (`supabase/patch-8-events.sql` in the brain folder) passes 121 checks in `test/test8.mjs`, run on copies of the brain with and without patch 7, and the test was shown to fail when the patch is broken three different ways. The capture key is `BRAIN_KEY_CAPTURE` in the brain's `.env` (hash only in the patch). The wake script version 2 and the install steps are in the brain's `wake/` folder; the script was exercised against stand-ins for Gmail, Calendar and the brain, not yet in a real Google account.

Smallest useful step first. Each step works on its own.

1. **Event list** (brain patch 8: table, four functions, keys for the station agents). Tested on the local copy like patch 7. *A founder runs it.*
2. **Wake script logs events.** One added call in `grok-wake.gs`; each founder pastes the new version. Grok's instructions gain "claim, then mark done". *From here, nothing arrives unrecorded.*
3. **Sweep** as a Claude scheduled task: unprocessed events, new Granola notes, recent Drive documents. Measure its usage for a week.
4. **Keeper and Pulse** as scheduled tasks. Pulse writes to the work zone; Today shows it.
5. *(needs the work zone live and Mentat connected, WORK-ZONE steps 1 to 3)* **Work extractor**, then **requests and the Planner**, replacing the dev-server agent.
6. **Code**: the GitHub-triggered task, when there is engineering work to track.
7. The intake strip in Mentat (review 3.4): per source, per day, received and processed.

## 11. What a founder does

- Run patch 8 when it is ready.
- Paste the updated wake script into Apps Script (each founder, once).
- Create the scheduled tasks in Claude (prompts will be supplied), add the brain's address to the allowed list, and store each task's key as a network secret.
- Update Grok's instructions with the short addition supplied.
