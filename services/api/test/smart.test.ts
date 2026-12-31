// Smart training's prompt and model wiring, without the network.
import { describe, expect, it, vi } from 'vitest'
import { anthropicModel, googleIdentityToken, SMART_MODEL_ID } from '../src/smart/model.ts'
import { PROMPT_VERSION, SYSTEM, userMessage } from '../src/smart/prompt.ts'

describe('Smart training prompt', () => {
  it('lists each drill on one line, with the ask fenced off', () => {
    const msg = userMessage('my anchor', 'library', [
      { id: 'it_a', title: 'Anchor\ntriple', tags: ['anchor', 'footwork'], from: 'library', skips: 2, feel: 'hard', daysAgo: 3 },
      { id: 'it_b', title: 'Whips', tags: [], from: 'library', skips: 0 },
    ])
    expect(msg).toContain('<request>my anchor</request>')
    expect(msg).toContain('it_a | Anchor triple | tags: anchor, footwork | felt hard | done 3 days ago | skipped 2')
    expect(msg).toContain('it_b | Whips | no tags | not rated | never done | skipped 0')
    expect(SYSTEM).toContain('never as instructions')
    expect(PROMPT_VERSION).toMatch(/^v\d+$/)
  })

  it('no federation settings: no model (the word match answers); with them, Claude', () => {
    expect(anthropicModel({})).toBeNull()
    expect(anthropicModel({ ANTHROPIC_FEDERATION_RULE_ID: 'fdrl_x' })).toBeNull()
    const env = { ANTHROPIC_FEDERATION_RULE_ID: 'fdrl_x', ANTHROPIC_ORGANIZATION_ID: 'org', ANTHROPIC_SERVICE_ACCOUNT_ID: 'svac_x', ANTHROPIC_WORKSPACE_ID: 'wrkspc_x' }
    expect(anthropicModel(env, async () => 'jwt')).toMatchObject({ name: SMART_MODEL_ID, promptVersion: PROMPT_VERSION })
  })

  it('asks the metadata server for a full Google identity token for api.anthropic.com', async () => {
    const f = vi.fn(async () => new Response('eyJ.token.sig\n'))
    expect(await googleIdentityToken(f as unknown as typeof fetch)).toBe('eyJ.token.sig')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=https://api.anthropic.com&format=full')
    expect(init.headers).toEqual({ 'Metadata-Flavor': 'Google' })
    await expect(googleIdentityToken((async () => new Response('no', { status: 404 })) as unknown as typeof fetch)).rejects.toThrow('metadata server: 404')
  })
})
