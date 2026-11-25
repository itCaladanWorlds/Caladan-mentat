/* The scheduling engine's interface, exactly as docs/SCHEDULER.md specifies. Implemented in packages/engine. */
import type { Day, Kind, Status } from './model.ts';

export interface EngineItem {
  id: string;
  kind: Kind;
  parentId?: string;
  status: Status;
  priority: number;
  rank: string;
  assigneeId?: string;
  estimateDays?: number;
  progress?: number;
  due?: Day;
  dueKind?: 'hard' | 'soft';
  notBefore?: Day;
  pinned?: [Day, Day];
  started?: Day;
  finished?: Day;
  /** A redacted stub the caller cannot see: treat as immovable. */
  fixed?: [Day, Day];
}

export interface EngineDep {
  from: string;
  to: string;
  lagDays: number;
}

export interface EnginePerson {
  id: string;
  capacity: number;
  workdays: number[];
  timeOff: [Day, Day][];
}

export interface Input {
  today: Day;
  items: EngineItem[];
  deps: EngineDep[];
  people: EnginePerson[];
  calendar: { holidays: Day[] };
  options?: { bufferShare?: number; minBufferDays?: number; level?: boolean };
}

export type ItemState = 'ok' | 'at_risk' | 'late' | 'unschedulable';

/** Why an item starts when it does. The app turns these into a sentence. */
export type Reason =
  | { kind: 'today' }
  | { kind: 'dependency'; on: string; lagDays: number }
  | { kind: 'not_before'; day: Day }
  | { kind: 'pinned' }
  | { kind: 'fixed' }
  | { kind: 'capacity'; personId: string }
  | { kind: 'waiting' }
  | { kind: 'missing_estimate' }
  | { kind: 'cycle'; members: string[] };

export type Problem =
  | { kind: 'cycle'; ids: string[] }
  | { kind: 'overload'; personId: string; week: Day; plannedDays: number; capacityDays: number }
  | { kind: 'missing_estimate'; ids: string[] }
  | { kind: 'unassigned'; ids: string[] }
  | { kind: 'hard_date_missed'; ids: string[] }
  | { kind: 'dep_on_dropped'; ids: string[] };

export interface ItemSchedule {
  start: Day;
  end: Day;
  lateStart: Day;
  lateEnd: Day;
  slackDays: number;
  critical: boolean;
  state: ItemState;
  reasons: Reason[];
}

export interface ObjectiveHealth {
  target?: Day;
  projectedEnd: Day;
  marginDays: number;
  state: 'ok' | 'at_risk' | 'late';
  criticalPath: string[];
}

export interface Load {
  personId: string;
  /** Monday of the week. */
  week: Day;
  plannedDays: number;
  capacityDays: number;
}

export interface Output {
  items: Record<string, ItemSchedule>;
  objectives: Record<string, ObjectiveHealth>;
  load: Load[];
  problems: Problem[];
}

export interface Moved {
  id: string;
  before: [Day, Day];
  after: [Day, Day];
  /** Working-day deltas would need a calendar; these are calendar-day deltas, positive = later. */
  startDelta: number;
  endDelta: number;
}

export interface ObjectiveChange {
  id: string;
  projectedBefore: Day;
  projectedAfter: Day;
  marginBefore: number;
  marginAfter: number;
  stateBefore: ObjectiveHealth['state'];
  stateAfter: ObjectiveHealth['state'];
}

export interface Diff {
  moved: Moved[];
  newlyLate: string[];
  newlyAtRisk: string[];
  recovered: string[];
  objectives: ObjectiveChange[];
  /** Person-weeks that were within capacity before and are over it after. */
  overloads: Load[];
}
