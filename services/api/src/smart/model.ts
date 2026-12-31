// The model behind Smart training's "describe what you want" pick. A cheap,
// fast one: it only matches a request to drill names and tags. Swappable in
// tests (DepsInput.smartModel); null when there's no ANTHROPIC_API_KEY, and the
// route falls back to the word match.
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import type { SmartCandidate, SmartSource } from '@8bit/shared'
import { PROMPT_VERSION, SYSTEM, userMessage } from './prompt.ts'

export const SMART_MODEL_ID = 'claude-haiku-5-5'

export interface SmartModelAnswer {
  ids: string[]
  why: string
}
export interface SmartModel {
  /** The model's name, kept with each pick. */
  name: string
  promptVersion: string
  pick(ask: string, source: SmartSource, candidates: readonly SmartCandidate[]): Promise<SmartModelAnswer>
}

const Answer = z.object({ ids: z.array(z.string()), why: z.string() })

export function anthropicModel(apiKey: string | undefined = process.env.ANTHROPIC_API_KEY): SmartModel | null {
  if (!apiKey) return null
  // Under Cloud Run's 30 s request limit, with one retry.
  const client = new Anthropic({ apiKey, timeout: 12_000, maxRetries: 1 })
  return {
    name: SMART_MODEL_ID,
    promptVersion: PROMPT_VERSION,
    async pick(ask, source, candidates) {
      const res = await client.messages.parse({
        model: SMART_MODEL_ID,
        max_tokens: 4000,
        output_config: { effort: 'low', format: zodOutputFormat(Answer) },
        system: SYSTEM,
        messages: [{ role: 'user', content: userMessage(ask, source, candidates) }],
      })
      if (res.stop_reason !== 'end_turn' || !res.parsed_output) throw new Error(`smart pick: no usable answer (${res.stop_reason})`)
      return res.parsed_output
    },
  }
}
