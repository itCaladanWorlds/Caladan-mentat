/* The command agent: one request in, an answer and a change set out. The caller supplies the Anthropic client, so the
   same code runs in the dev server today and in a Supabase Edge Function later (docs/AI.md). It never writes data:
   the change set goes to the person for review, and the policy decides what applies on its own. */
import type Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { agentOutputSchema } from './schema.ts';
import { SYSTEM, userMessage } from './prompt.ts';
import { toProposal } from './convert.ts';
import type { AgentInput, AgentResult } from './types.ts';

export type { AgentInput, AgentResult, CompactItem } from './types.ts';
export { toProposal } from './convert.ts';

export const MODEL = 'claude-opus-5-5';
// Per million tokens, for the spend line in Settings (claude-opus-5-5, November 2026).
const PRICE = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };

export class AgentRefused extends Error {}

export async function runAgent(client: Anthropic, input: AgentInput): Promise<AgentResult> {
  const started = Date.now();
  if (!input.text.trim()) throw new Error('Say what you want done.');
  if (input.text.length > 60_000)
    throw new Error('That is too long to send in one go; paste one meeting at a time.');

  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    // A refusal on this model is retried on a fallback model inside the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: betaZodOutputFormat(agentOutputSchema) },
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userMessage(input) }],
  });

  if (res.stop_reason === 'refusal')
    throw new AgentRefused('The model declined this request. Try rewording it.');
  if (res.stop_reason === 'max_tokens')
    throw new Error('The answer was too long and got cut off. Try a smaller request.');
  const out = res.parsed_output;
  if (!out) throw new Error('The model did not return a usable answer. Try again.');

  const { proposal, skipped } = toProposal(out, input, 'command');
  const u = res.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const costUsd =
    (u.input_tokens * PRICE.input +
      u.output_tokens * PRICE.output +
      cacheRead * PRICE.cacheRead +
      cacheWrite * PRICE.cacheWrite) /
    1e6;
  return {
    answer: out.answer,
    questions: out.questions.slice(0, 3),
    proposal,
    skipped,
    model: res.model,
    usage: { input: u.input_tokens + cacheRead + cacheWrite, output: u.output_tokens, cacheRead, costUsd },
    ms: Date.now() - started,
  };
}
