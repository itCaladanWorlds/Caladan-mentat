/* The access rules from supabase/migrations/…_foundation.sql, restated for demo mode only.
   In normal use the database applies them and this file is not involved. */
import type { DepRow, ItemRow, MemberRow, SpaceRow } from '@mentat/shared';

export interface SpaceMemberRow {
  space_id: string;
  member_id: string;
}

export interface Snapshot {
  members: MemberRow[];
  spaces: SpaceRow[];
  space_members: SpaceMemberRow[];
  items: ItemRow[];
  deps: DepRow[];
}

export function visibleTo(me: MemberRow, s: Snapshot): Snapshot {
  if (me.role === 'founder') return s;
  const mine = new Set(s.space_members.filter((sm) => sm.member_id === me.id).map((sm) => sm.space_id));
  const spaces = s.spaces.filter((sp) => !sp.founders_only && mine.has(sp.id));
  const spaceIds = new Set(spaces.map((sp) => sp.id));
  const items = s.items.filter((i) => spaceIds.has(i.space_id) && !i.founders_only);
  const itemIds = new Set(items.map((i) => i.id));
  return {
    members: s.members,
    spaces,
    space_members: s.space_members.filter((sm) => sm.member_id === me.id),
    items,
    deps: s.deps.filter((d) => itemIds.has(d.from_id) && itemIds.has(d.to_id)),
  };
}
