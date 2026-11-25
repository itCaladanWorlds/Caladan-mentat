-- Mentat foundation: people, spaces, workstreams, items and dependencies, with simple founder/member access.
-- Brief 10 (docs/briefs/10-database.md) adds the rest of docs/DATA-MODEL.md in later migration files.
-- Never edit this file once it has been applied anywhere; add a new migration instead.

create schema if not exists private;

-- ---------- people and access ----------

create table public.members (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid unique references auth.users (id) on delete set null,
  email          text not null unique check (email = lower(email)),
  name           text not null,
  role           text not null default 'member' check (role in ('founder', 'member', 'guest')),
  brain_identity text check (brain_identity in ('eugenio', 'alex')),
  capacity       numeric(3, 2) not null default 0.8 check (capacity > 0 and capacity <= 1),
  workdays       smallint[] not null default '{1,2,3,4,5}',
  colour         text,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  constraint brain_identity_founders_only check (brain_identity is null or role = 'founder')
);

create table public.spaces (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique check (key ~ '^[a-z][a-z0-9-]{1,30}$'),
  name          text not null,
  founders_only boolean not null default false
);

create table public.space_members (
  space_id  uuid not null references public.spaces (id),
  member_id uuid not null references public.members (id),
  primary key (space_id, member_id)
);

create table public.workstreams (
  id     uuid primary key default gen_random_uuid(),
  name   text not null unique,
  colour text
);

-- ---------- who is asking (private schema: not exposed through the API) ----------

-- The signed-in person's member id: matched on the auth user, or on email before their first sign-in links it.
create or replace function private.me() returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.members m
  where m.active
    and (m.user_id = auth.uid() or m.email = lower(coalesce(auth.jwt() ->> 'email', '')))
  order by (m.user_id = auth.uid()) desc nulls last
  limit 1;
$$;

create or replace function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m where m.id = private.me();
$$;

create or replace function private.is_founder() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'founder', false);
$$;

-- Spaces whose work the signed-in person may see: all of them for a founder; otherwise the shared spaces they belong to.
create or replace function private.my_spaces() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.spaces s
  where private.is_founder()
     or (not s.founders_only
         and exists (select 1 from public.space_members sm where sm.space_id = s.id and sm.member_id = private.me()));
$$;

-- Link the auth user to their member row on first sign-in, so later checks match on id, not email.
create or replace function public.claim_membership() returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  update public.members set user_id = auth.uid()
  where user_id is null and active and email = lower(coalesce(auth.jwt() ->> 'email', ''))
  returning id into m;
  return coalesce(m, private.me());
end $$;

-- ---------- work ----------

create sequence public.item_key_seq;

create table public.items (
  id            uuid primary key default gen_random_uuid(),
  key           text not null unique default ('MNT-' || nextval('public.item_key_seq')),
  kind          text not null check (kind in ('objective', 'milestone', 'task')),
  parent_id     uuid references public.items (id),
  space_id      uuid not null references public.spaces (id),
  workstream_id uuid references public.workstreams (id),
  founders_only boolean not null default false,
  title         text not null check (length(title) between 1 and 300),
  description   text,
  status        text not null default 'todo'
                check (status in ('backlog', 'todo', 'doing', 'waiting', 'blocked', 'done', 'dropped')),
  priority      smallint not null default 3 check (priority between 0 and 4),
  assignee_id   uuid references public.members (id),
  estimate_days numeric(6, 2) check (estimate_days >= 0),
  progress      smallint check (progress between 0 and 100),
  due_on        date,
  due_kind      text check (due_kind in ('hard', 'soft')),
  not_before    date,
  pinned_start  date,
  pinned_end    date,
  waiting_on    text,
  started_on    date,
  finished_on   date,
  rank          text not null default 'm',
  source        text not null default 'manual'
                check (source in ('manual', 'agent', 'brain', 'granola', 'grok', 'claude', 'github', 'drive')),
  source_ref    jsonb,
  fields        jsonb not null default '{}',
  created_by    uuid references public.members (id) default private.me(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archived_at   timestamptz,
  constraint parent_not_self check (parent_id is distinct from id),
  constraint pinned_both_or_neither check ((pinned_start is null) = (pinned_end is null)),
  constraint pinned_in_order check (pinned_start is null or pinned_start <= pinned_end),
  constraint milestone_has_no_estimate check (kind <> 'milestone' or coalesce(estimate_days, 0) = 0)
);
create index items_parent on public.items (parent_id);
create index items_space on public.items (space_id) where archived_at is null;
create index items_assignee on public.items (assignee_id) where archived_at is null;

create table public.deps (
  from_id  uuid not null references public.items (id),
  to_id    uuid not null references public.items (id),
  lag_days smallint not null default 0 check (lag_days between 0 and 250),
  primary key (from_id, to_id),
  constraint dep_not_self check (from_id <> to_id)
);
create index deps_to on public.deps (to_id);

create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger items_touch before update on public.items for each row execute function private.touch_updated_at();

-- ---------- access rules ----------

alter table public.members       enable row level security;
alter table public.spaces        enable row level security;
alter table public.space_members enable row level security;
alter table public.workstreams   enable row level security;
alter table public.items         enable row level security;
alter table public.deps          enable row level security;

-- Anyone signed in and on the list sees who is on the team. (Brief 10 narrows email and capacity to founders and self.)
create policy members_read  on public.members for select to authenticated using (private.me() is not null);
create policy members_write on public.members for all    to authenticated using (private.is_founder()) with check (private.is_founder());

create policy spaces_read  on public.spaces for select to authenticated using (id in (select private.my_spaces()));
create policy spaces_write on public.spaces for all    to authenticated using (private.is_founder()) with check (private.is_founder());

create policy space_members_read  on public.space_members for select to authenticated
  using (private.is_founder() or member_id = private.me());
create policy space_members_write on public.space_members for all to authenticated
  using (private.is_founder()) with check (private.is_founder());

create policy workstreams_read  on public.workstreams for select to authenticated using (private.me() is not null);
create policy workstreams_write on public.workstreams for all    to authenticated using (private.is_founder()) with check (private.is_founder());

-- Items: founders see everything; others see items in their shared spaces that are not marked founders-only.
create policy items_read on public.items for select to authenticated
  using (private.is_founder() or (space_id in (select private.my_spaces()) and not founders_only));
create policy items_insert on public.items for insert to authenticated
  with check (private.is_founder()
              or (private.my_role() = 'member' and space_id in (select private.my_spaces()) and not founders_only));
create policy items_update on public.items for update to authenticated
  using (private.is_founder()
         or (private.my_role() = 'member' and space_id in (select private.my_spaces()) and not founders_only))
  with check (private.is_founder()
              or (private.my_role() = 'member' and space_id in (select private.my_spaces()) and not founders_only));

-- A dependency is visible and writable only when both ends are (the subqueries run under the items rules).
create policy deps_read on public.deps for select to authenticated
  using (exists (select 1 from public.items i where i.id = from_id)
         and exists (select 1 from public.items i where i.id = to_id));
create policy deps_insert on public.deps for insert to authenticated
  with check (private.my_role() in ('founder', 'member')
              and exists (select 1 from public.items i where i.id = from_id)
              and exists (select 1 from public.items i where i.id = to_id));
create policy deps_delete on public.deps for delete to authenticated
  using (private.my_role() in ('founder', 'member')
         and exists (select 1 from public.items i where i.id = from_id)
         and exists (select 1 from public.items i where i.id = to_id));

-- ---------- grants: nothing for anonymous callers; items are archived, never deleted ----------

-- Supabase grants every table to anon and authenticated by default; start from nothing and grant exactly.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select, insert, update on public.members, public.spaces, public.space_members, public.workstreams, public.items
  to authenticated;
grant delete on public.space_members to authenticated;
grant select, insert, delete on public.deps to authenticated;
grant usage on sequence public.item_key_seq to authenticated;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function public.claim_membership() from public, anon;
grant execute on function public.claim_membership() to authenticated;

-- ---------- live updates ----------

do $$ begin
  alter publication supabase_realtime add table public.items, public.deps;
exception when undefined_object then null;
end $$;
