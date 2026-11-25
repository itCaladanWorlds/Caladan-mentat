import type { Day, Proposal } from '@mentat/shared';

/** The slice of the workspace an agent sees: only what the asking person can see, one line per item. */
export interface CompactItem {
  id: string;
  key: string;
  kind: 'objective' | 'milestone' | 'task';
  title: string;
  status: string;
  assignee_id: string | null;
  parent_id: string | null;
  due_on: Day | null;
  estimate_days: number | null;
  workstream_id: string | null;
  /** Computed by the engine, for context only. */
  planned?: [Day, Day];
  late?: boolean;
}

export interface AgentInput {
  text: string;
  today: Day;
  me: { id: string; name: string };
  /** The item the person was looking at, if any (e.g. asking from its drawer). */
  focusKey?: string | null;
  workspace: {
    members: { id: string; name: string; role: string; capacity?: number }[];
    workstreams: { id: string; name: string }[];
    items: CompactItem[];
  };
}

export interface AgentResult {
  answer: string;
  questions: string[];
  proposal: Proposal | null;
  skipped: { step: number; reason: string }[];
  model: string;
  usage: { input: number; output: number; cacheRead: number; costUsd: number };
  ms: number;
}
