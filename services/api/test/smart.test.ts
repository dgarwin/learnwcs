// Smart training's prompt and model wiring, without the network.
import { describe, expect, it } from 'vitest'
import { anthropicModel, SMART_MODEL_ID } from '../src/smart/model.ts'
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

  it('no key: no model (the word match answers)', () => {
    expect(anthropicModel('')).toBeNull()
    expect(anthropicModel('sk-test')).toMatchObject({ name: SMART_MODEL_ID, promptVersion: PROMPT_VERSION })
  })
})
