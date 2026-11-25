/* Overlay draft operations on an engine Input, so a preview, an agent's simulate tool and the resched function
   all see a change set the same way (docs/SCHEDULER.md, "Scenarios").
   Stub from the foundation: implemented with the roadmap brief (20). */
import type { Input } from './engine-types.ts';
import type { Op } from './ops.ts';

export function applyOps(input: Input, ops: Op[]): Input {
  if (ops.length === 0) return input;
  throw new Error('applyOps is not implemented yet (docs/briefs/20-roadmap.md)');
}
