# The work door: how agents read and write tasks

Agents and bots never sign in and never touch tables. They call five functions over HTTPS with their own key in the body, the same way bots call the brain. Defined in `supabase/brain/patch-10-work-door.sql` (run in the brain's project after patch 7).

## Keys

| Scope | May do | Example |
| --- | --- | --- |
| `build` | The five functions below, on **build-stream items only**. Refused by every `brain_*` function, so it cannot read the knowledge zone. | `foreman` (the build orchestrator) |
| `full` | The five functions on either stream, plus the brain's own functions | `grok`, `claude`, `station` |

Only the hash of a key is stored (`public.bot_keys`). A key is made on the machine that will use it and never leaves it: not in a repository, a chat or a log.

### Making a key (a founder, on the station)

In Terminal, in this folder. It makes a key, saves it to the git-ignored `.env` as `MENTAT_KEY_FOREMAN`, and puts one line of SQL holding only its hash on the clipboard:

```sh
K="mnt_$(openssl rand -hex 24)" && echo "MENTAT_KEY_FOREMAN=$K" >> .env && echo "insert into public.bot_keys (name, key_hash, can_import, scope) values ('foreman', '$(printf %s "$K" | shasum -a 256 | cut -d' ' -f1)', false, 'build') on conflict (name) do update set key_hash = excluded.key_hash, can_import = false, scope = 'build';" | pbcopy
```

Paste that line into the Supabase SQL editor and run it. Running the command again replaces the key (remove the old line from `.env`).

## Calling

`POST https://<project>.supabase.co/rest/v1/rpc/<function>` with headers `apikey: <publishable key>` and `Content-Type: application/json`, and a JSON body.

| Function | Body | Returns |
| --- | --- | --- |
| `work_list` | `{key, status?, stream?, lim?}`. `status`: `ready` (default: tasks in `todo` with nothing left to wait for), `open`, any single status, or `null` for all | A list of items |
| `work_get` | `{key, item}` (`item` is a key such as `MNT-120`) | The item with description, children and the last 30 comments |
| `work_capture` | `{key, item: {title, kind?, parent?, description?, estimate_days?, status?, priority?, fields?, after?}}`. `after` lists the keys it waits for; a new item starts in `backlog` or `todo` | The new item |
| `work_update` | `{key, item, set: {status?, title?, description?, progress?, waiting_on?, priority?, estimate_days?, fields?}}`. `fields` is merged, not replaced | The item |
| `work_comment` | `{key, item, body, kind?}` | `{ok, item}` |

Each item comes back as `{key, kind, title, status, priority, parent, estimate_days, due_on, assignee, stream, fields, waits_for}`. `fields.plan_id` is the build plan's own id (for example `O01`), `fields.owner_key` says who carries it out (`agent` or a person), `fields.lead`, `fields.agent`, `fields.runs_on` and `fields.tier` come from the plan.

```sh
curl -s "$BRAIN_URL/rest/v1/rpc/work_list" -H "apikey: $BRAIN_PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d "{\"key\": \"$MENTAT_KEY_FOREMAN\"}"
```

## Rules the database enforces

- A `build` key sees, changes and creates build-stream items only; anything it creates without a parent is build; it cannot move an item to another stream.
- Nothing is deleted. Every change is logged with the bot's name (`work.changes`), and comments carry it too.
- People decide what starts: an agent may only pick up what `work_list` returns as `ready`, which means a person moved it from `backlog` to `todo` and everything it waits for is done.

## Tested

On an in-process copy (12 Dec 2026): 23 checks, including that the foreman key is refused by the brain, cannot read or change a company item, and that finishing one task makes the next one ready.
