/* Dev server only: runs the command agent with the key from this process's environment.
   In production the same runAgent() runs inside a Supabase Edge Function (docs/briefs/21-agents.md). */
import Anthropic from '@anthropic-ai/sdk';
import { runAgent as run, type AgentInput, type AgentResult } from '@mentat/agent';

let client: Anthropic | null = null;

export function runAgent(input: AgentInput): Promise<AgentResult> {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  return run(client, input);
}
