// The model behind Smart training's "describe what you want" pick. A cheap,
// fast one: it only matches a request to drill names and tags. Swappable in
// tests (DepsInput.smartModel); null without the federation settings, and the
// route falls back to the word match.
//
// No API key: the api signs in with Workload Identity Federation. Cloud Run's
// metadata server gives a Google identity token for the api's service account,
// and the SDK exchanges it for a short-lived Anthropic token (and again before
// that expires). The rule in the Claude Console trusts that service account.
import Anthropic from '@anthropic-ai/sdk'
import { oidcFederationProvider } from '@anthropic-ai/sdk/lib/credentials/oidc-federation'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { SmartFeel, type SmartSource } from '@8bit/shared'
import { PROMPT_VERSION, SYSTEM, userMessage } from './prompt.ts'

export const SMART_MODEL_ID = 'claude-haiku-5-5'

export interface SmartModelAnswer {
  tags: string[]
  feel: SmartFeel[]
  why: string
}
export interface SmartModel {
  /** The model's name, kept with each pick. */
  name: string
  promptVersion: string
  fill(ask: string, source: SmartSource, tags: readonly string[]): Promise<SmartModelAnswer>
}

const Answer = z.object({ tags: z.array(z.string()), feel: z.array(SmartFeel), why: z.string() })

/** The federation settings (infra/main.tf sets them on the api when smart_training_model is on). */
export interface FederationEnv {
  ANTHROPIC_FEDERATION_RULE_ID?: string
  ANTHROPIC_ORGANIZATION_ID?: string
  ANTHROPIC_SERVICE_ACCOUNT_ID?: string
  ANTHROPIC_WORKSPACE_ID?: string
}

const METADATA_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=https://api.anthropic.com&format=full'

/** A Google identity token for the api's service account. format=full adds the email claim the rule matches. */
export async function googleIdentityToken(f: typeof fetch = fetch): Promise<string> {
  const res = await f(METADATA_URL, { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`metadata server: ${res.status}`)
  return (await res.text()).trim()
}

export function anthropicModel(env: FederationEnv = process.env, identityToken: () => Promise<string> = googleIdentityToken): SmartModel | null {
  const ruleId = env.ANTHROPIC_FEDERATION_RULE_ID
  const orgId = env.ANTHROPIC_ORGANIZATION_ID
  if (!ruleId || !orgId) return null
  const client = new Anthropic({
    credentials: oidcFederationProvider({
      identityTokenProvider: identityToken,
      federationRuleId: ruleId,
      organizationId: orgId,
      serviceAccountId: env.ANTHROPIC_SERVICE_ACCOUNT_ID || undefined,
      workspaceId: env.ANTHROPIC_WORKSPACE_ID || undefined,
      baseURL: 'https://api.anthropic.com',
      fetch,
    }),
    // Under Cloud Run's 30 s request limit, with one retry.
    timeout: 12_000,
    maxRetries: 1,
  })
  return {
    name: SMART_MODEL_ID,
    promptVersion: PROMPT_VERSION,
    async fill(ask, source, tags) {
      const res = await client.messages.parse({
        model: SMART_MODEL_ID,
        max_tokens: 4000,
        output_config: { effort: 'low', format: zodOutputFormat(Answer) },
        system: SYSTEM,
        messages: [{ role: 'user', content: userMessage(ask, source, tags) }],
      })
      if (res.stop_reason !== 'end_turn' || !res.parsed_output) throw new Error(`smart pick: no usable answer (${res.stop_reason})`)
      return res.parsed_output
    },
  }
}
