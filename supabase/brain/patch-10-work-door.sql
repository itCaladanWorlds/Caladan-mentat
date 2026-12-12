-- Patch 10 (12 Dec 2026): the work door. Bots read and write the work zone through five functions, with a key in the
-- body like every brain_* call. Run once in the Supabase SQL editor, after patch-7. Safe to run again.
--
--   1. bot_keys.scope gains 'build': a key that may use the work door on build-stream items only. It is refused by
--      every brain_* function (public.bot() accepts 'full' only), so it can never read the knowledge zone.
--   2. A bot named foreman with scope 'build' (hash only here; the key lives in the station's .env).
--   3. work_list, work_get, work_capture, work_update, work_comment. A 'full' key may use them on either stream;
--      a 'build' key only on items whose stream is build, and whatever it creates is build.
--   Stream = fields.stream of the item or its nearest ancestor, default 'company' (Mentat docs/DATA-MODEL.md).

begin;

alter table public.bot_keys drop constraint if exists bot_keys_scope;
alter table public.bot_keys add constraint bot_keys_scope check (scope in ('full', 'capture', 'build'));

insert into public.bot_keys (name, key_hash, can_import, scope)
values ('foreman', '725bf6d29b0fe7090e6a896dbf9fd5c652be55c84e0dcc33764fb78d0559eb94', false, 'build')
on conflict (name) do update set key_hash = excluded.key_hash, can_import = false, scope = 'build';

create or replace function work.stream_of(p_item uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare cur uuid := p_item; s text; hops int := 0;
begin
  while cur is not null and hops < 64 loop
    select i.fields ->> 'stream', i.parent_id into s, cur from work.items i where i.id = cur;
    if s in ('build', 'company') then return s; end if;
    hops := hops + 1;
  end loop;
  return 'company';
end $$;

-- Who is calling, and how far they may reach. Returns the key's scope ('full' or 'build').
create or replace function public.work_bot(p_key text) returns text
language plpgsql security definer set search_path = public as $$
declare b text; s text;
begin
  select name, scope into b, s from bot_keys where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if b is null then raise exception 'invalid key'; end if;
  if s not in ('full', 'build') then raise exception 'this key may not use the work door'; end if;
  perform set_config('brain.by', b, true);
  return s;
end $$;

-- One item by key, checked against the caller's reach.
create or replace function work.door_item(p_scope text, p_item text) returns work.items
language plpgsql stable security definer set search_path = '' as $$
declare i work.items;
begin
  select * into i from work.items where key = p_item and archived_at is null;
  if i.id is null then raise exception 'no item %', p_item; end if;
  if p_scope = 'build' and work.stream_of(i.id) <> 'build' then raise exception 'no item %', p_item; end if;
  return i;
end $$;

create or replace function work.door_json(i work.items) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'key', i.key, 'kind', i.kind, 'title', i.title, 'status', i.status, 'priority', i.priority,
    'parent', (select p.key from work.items p where p.id = i.parent_id),
    'estimate_days', i.estimate_days, 'due_on', i.due_on, 'assignee', (select p.name from work.people p where p.id = i.assignee_id),
    'stream', work.stream_of(i.id), 'fields', i.fields,
    'waits_for', coalesce((select jsonb_agg(f.key order by f.key) from work.deps d join work.items f on f.id = d.from_id
                           where d.to_id = i.id and f.status not in ('done', 'dropped') and f.archived_at is null), '[]'::jsonb));
$$;

-- List items. status: one status, 'open' (everything not done or dropped), 'ready' (todo with nothing left to wait for), or null for all.
create or replace function public.work_list(key text, status text default 'ready', stream text default 'build', lim int default 50) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sc text := work_bot(key); st text := case when sc = 'build' then 'build' else coalesce(stream, 'build') end;
begin
  return coalesce((select jsonb_agg(j) from (
    select work.door_json(i) j from work.items i
    where i.archived_at is null and work.stream_of(i.id) = st
      and (work_list.status is null
        or (work_list.status = 'open' and i.status not in ('done', 'dropped'))
        or (work_list.status = 'ready' and i.status = 'todo' and i.kind = 'task' and not exists (
              select 1 from work.deps d join work.items f on f.id = d.from_id
              where d.to_id = i.id and f.status not in ('done', 'dropped') and f.archived_at is null))
        or i.status = work_list.status)
    order by i.priority, i.rank, i.key
    limit least(greatest(coalesce(lim, 50), 1), 500)) x), '[]'::jsonb);
end $$;

create or replace function public.work_get(key text, item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sc text := work_bot(key); i work.items := work.door_item(sc, item);
begin
  return work.door_json(i) || jsonb_build_object(
    'description', i.description, 'started_on', i.started_on, 'finished_on', i.finished_on,
    'children', coalesce((select jsonb_agg(jsonb_build_object('key', c.key, 'title', c.title, 'status', c.status) order by c.rank, c.key)
                          from work.items c where c.parent_id = i.id and c.archived_at is null), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('at', c.created_at, 'by', coalesce(c.author, (select p.name from work.people p where p.id = c.author_id)), 'kind', c.kind, 'body', c.body) order by c.created_at)
                          from (select * from work.comments c where c.item_id = i.id order by c.created_at desc limit 30) c), '[]'::jsonb));
end $$;

-- Create an item. item: {title, kind?, parent? (key), description?, estimate_days?, status? ('backlog' or 'todo'), priority?, fields?, after? [keys it waits for]}
create or replace function public.work_capture(key text, item jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sc text := work_bot(key); p work.items; n work.items; k text; f work.items;
        st text := coalesce(item ->> 'status', 'backlog'); kd text := coalesce(item ->> 'kind', 'task');
        fl jsonb := coalesce(item -> 'fields', '{}'::jsonb);
begin
  if coalesce(item ->> 'title', '') = '' then raise exception 'title is required'; end if;
  if st not in ('backlog', 'todo') then raise exception 'a new item starts in backlog or todo'; end if;
  if item ? 'parent' and item ->> 'parent' is not null then p := work.door_item(sc, item ->> 'parent'); end if;
  if sc = 'build' or (p.id is null and not fl ? 'stream') then
    if p.id is null then fl := fl || jsonb_build_object('stream', case when sc = 'build' then 'build' else coalesce(fl ->> 'stream', 'company') end);
    else fl := fl - 'stream'; end if;
  end if;
  insert into work.items (kind, title, description, parent_id, space_id, founders_only, status, priority, estimate_days, source, fields, created_by)
  values (kd, left(item ->> 'title', 300), item ->> 'description', p.id,
          coalesce(p.space_id, (select s.id from work.spaces s where s.key = case when coalesce(fl ->> 'stream', 'company') = 'build' then 'tech' else 'company' end)),
          coalesce(p.founders_only, false), st, coalesce((item ->> 'priority')::smallint, 3),
          case when kd = 'task' then (item ->> 'estimate_days')::numeric end, 'agent',
          fl || jsonb_build_object('owner_key', coalesce(fl ->> 'owner_key', 'agent')), null)
  returning * into n;
  for k in select jsonb_array_elements_text(coalesce(item -> 'after', '[]'::jsonb)) loop
    f := work.door_item(sc, k);
    insert into work.deps (from_id, to_id) values (f.id, n.id) on conflict do nothing;
  end loop;
  return work.door_json(n);
end $$;

-- Change an item. set: any of {status, title, description, progress, waiting_on, priority, estimate_days, fields (merged)}
create or replace function public.work_update(key text, item text, set jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sc text := work_bot(key); i work.items := work.door_item(sc, item); bad text;
begin
  select string_agg(x, ', ') into bad from jsonb_object_keys(set) x
  where x not in ('status', 'title', 'description', 'progress', 'waiting_on', 'priority', 'estimate_days', 'fields');
  if bad is not null then raise exception 'cannot set: %', bad; end if;
  if sc = 'build' and (set -> 'fields') ? 'stream' then raise exception 'cannot set: fields.stream'; end if;
  update work.items w set
    status = coalesce(set ->> 'status', w.status),
    title = coalesce(left(set ->> 'title', 300), w.title),
    description = case when set ? 'description' then set ->> 'description' else w.description end,
    progress = case when set ? 'progress' then (set ->> 'progress')::smallint else w.progress end,
    waiting_on = case when set ? 'waiting_on' then set ->> 'waiting_on' else w.waiting_on end,
    priority = coalesce((set ->> 'priority')::smallint, w.priority),
    estimate_days = case when set ? 'estimate_days' then (set ->> 'estimate_days')::numeric else w.estimate_days end,
    fields = w.fields || coalesce(set -> 'fields', '{}'::jsonb)
  where w.id = i.id returning * into i;
  return work.door_json(i);
end $$;

create or replace function public.work_comment(key text, item text, body text, kind text default 'update') returns jsonb
language plpgsql security definer set search_path = public as $$
declare sc text := work_bot(key); i work.items := work.door_item(sc, item);
begin
  insert into work.comments (item_id, author_id, author, body, kind)
  values (i.id, null, current_setting('brain.by', true), body, case when kind in ('comment', 'update') then kind else 'update' end);
  return jsonb_build_object('ok', true, 'item', i.key);
end $$;

revoke execute on function public.work_bot(text), work.stream_of(uuid), work.door_item(text, text), work.door_json(work.items) from public, anon, authenticated;
revoke execute on function public.work_list(text, text, text, int), public.work_get(text, text), public.work_capture(text, jsonb),
  public.work_update(text, text, jsonb), public.work_comment(text, text, text, text) from public;
grant execute on function public.work_list(text, text, text, int), public.work_get(text, text), public.work_capture(text, jsonb),
  public.work_update(text, text, jsonb), public.work_comment(text, text, text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
