/* Row shapes as stored in Postgres (snake_case, see docs/DATA-MODEL.md).
   This file and DATA-MODEL.md are the contract: change them together, through the integrating session. */

/** A calendar day, 'YYYY-MM-DD'. Scheduling works in whole days with no time zones. */
export type Day = string;

export const KINDS = ['objective', 'milestone', 'task'] as const;
export type Kind = (typeof KINDS)[number];

/** Fixed list. A new status means changing this file, DATA-MODEL.md, the database check and the app together. */
export const STATUSES = ['backlog', 'todo', 'doing', 'waiting', 'blocked', 'done', 'dropped'] as const;
export type Status = (typeof STATUSES)[number];
export const CLOSED_STATUSES: readonly Status[] = ['done', 'dropped'];

/** 0 none, 1 urgent, 2 high, 3 normal, 4 low. */
export type Priority = 0 | 1 | 2 | 3 | 4;

export const ROLES = ['founder', 'member', 'guest'] as const;
export type Role = (typeof ROLES)[number];

export type DueKind = 'hard' | 'soft';

export const SOURCES = ['manual', 'agent', 'brain', 'granola', 'grok', 'claude', 'github', 'drive'] as const;
export type Source = (typeof SOURCES)[number];

export interface MemberRow {
  id: string;
  user_id: string | null;
  email: string;
  name: string;
  role: Role;
  brain_identity: 'eugenio' | 'alex' | null;
  /** Share of a working day available for planned work, 0 to 1. */
  capacity: number;
  /** ISO weekday numbers, 1 = Monday ... 7 = Sunday. */
  workdays: number[];
  colour: string | null;
  active: boolean;
}

export interface SpaceRow {
  id: string;
  key: string;
  name: string;
  founders_only: boolean;
}

export interface WorkstreamRow {
  id: string;
  name: string;
  colour: string | null;
}

export interface ItemRow {
  id: string;
  key: string;
  kind: Kind;
  parent_id: string | null;
  space_id: string;
  workstream_id: string | null;
  founders_only: boolean;
  title: string;
  description: string | null;
  status: Status;
  priority: Priority;
  assignee_id: string | null;
  estimate_days: number | null;
  progress: number | null;
  due_on: Day | null;
  due_kind: DueKind | null;
  not_before: Day | null;
  pinned_start: Day | null;
  pinned_end: Day | null;
  waiting_on: string | null;
  started_on: Day | null;
  finished_on: Day | null;
  rank: string;
  source: Source;
  source_ref: Record<string, unknown> | null;
  fields: Record<string, unknown>;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface DepRow {
  from_id: string;
  to_id: string;
  lag_days: number;
}

export interface TimeOffRow {
  member_id: string;
  from_day: Day;
  to_day: Day;
  note: string | null;
}
