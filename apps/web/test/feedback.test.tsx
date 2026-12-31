// WS-ANALYTICS: the one-question feedback prompt. It shows from the 3rd
// finished session, and never again once answered or dismissed.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FeedbackPrompt } from '../src/features/feedback/FeedbackPrompt.tsx'
import { closePrompt, countSession, localFeedbackStore, shouldPrompt, type FeedbackState, type FeedbackStore } from '../src/features/feedback/store.ts'
import { renderApp } from './render.tsx'

function memStore(init: FeedbackState = { sessions: 0 }): FeedbackStore & { state: FeedbackState } {
  const s = { state: init } as FeedbackStore & { state: FeedbackState }
  s.load = async () => ({ ...s.state })
  s.save = async (n) => {
    s.state = { ...n }
  }
  return s
}

/** Shows S18's prompt for one finished session, as SessionDone does. */
async function finish(store: FeedbackStore, key: string) {
  const view = render(<FeedbackPrompt store={store} sessionKey={key} saved />)
  // Let the count land.
  await waitFor(async () => expect((await store.load()).last).toBe(key))
  return view
}

describe('feedback store', () => {
  it('counts each session once and prompts from the 3rd until closed', async () => {
    const st = memStore()
    expect(shouldPrompt(await countSession(st, 'a'))).toBe(false)
    expect((await countSession(st, 'a')).sessions).toBe(1)
    expect(shouldPrompt(await countSession(st, 'b'))).toBe(false)
    expect(shouldPrompt(await countSession(st, 'c'))).toBe(true)
    await closePrompt(st, 'dismissed', new Date('2026-12-15T00:00:00Z'))
    expect(shouldPrompt(await countSession(st, 'd'))).toBe(false)
    // Closing again keeps the first answer.
    expect((await closePrompt(st, 'answered')).closed).toBe('dismissed')
  })

  it('the fake build keeps it in localStorage', async () => {
    const m = new Map<string, string>()
    const st = localFeedbackStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) })
    await countSession(st, 'x')
    expect(JSON.parse(m.get('8bit.feedback.v1')!)).toEqual({ sessions: 1, last: 'x' })
  })
})

describe('feedback prompt', () => {
  it('stays hidden for sessions 1 and 2, appears after the 3rd, cozy and skippable', async () => {
    const st = memStore()
    ;(await finish(st, 's1')).unmount()
    expect(screen.queryByTestId('feedback-prompt')).toBeNull()
    ;(await finish(st, 's2')).unmount()
    expect(screen.queryByTestId('feedback-prompt')).toBeNull()
    await finish(st, 's3')
    expect(await screen.findByRole('heading', { name: 'How’s WCS Trainer feeling?' })).toBeTruthy()
    const choices = screen.getByRole('group', { name: 'How it feels' }).querySelectorAll('button')
    expect([...choices].map((b) => b.textContent)).toEqual(['Loving it', 'Pretty good', 'Finding my feet', 'Not for me yet'])
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/streak|missed|you haven|sorry to see/i)
  })

  it('answered: the note is optional and capped; it never shows again', async () => {
    const user = userEvent.setup()
    const st = memStore({ sessions: 2 })
    const view = await finish(st, 's3')
    await user.click(await screen.findByRole('button', { name: 'Pretty good' }))
    const note = screen.getByRole('textbox', { name: /Anything else/ }) as HTMLTextAreaElement
    expect(note.maxLength).toBe(280)
    await user.type(note, 'Short drills are great')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect((await screen.findByTestId('feedback-thanks')).textContent).toContain('Thank you')
    await waitFor(() => expect(st.state.closed).toBe('answered'))
    view.unmount()
    await finish(st, 's4')
    await finish(st, 's5')
    expect(screen.queryByTestId('feedback-prompt')).toBeNull()
  })

  it('dismissed: gone at once, and never shows again', async () => {
    const user = userEvent.setup()
    const st = memStore({ sessions: 2 })
    const view = await finish(st, 's3')
    await user.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByTestId('feedback-prompt')).toBeNull()
    await waitFor(() => expect(st.state.closed).toBe('dismissed'))
    view.unmount()
    await finish(st, 's4')
    expect(screen.queryByTestId('feedback-prompt')).toBeNull()
  })
})

describe('Give feedback, in the main menu', () => {
  it('opens the same question in a pop-up, any time', async () => {
    const user = userEvent.setup()
    renderApp('/train')
    await user.click(await screen.findByRole('button', { name: 'Menu' }))
    await user.click(screen.getByTestId('app-menu-feedback'))
    const box = await screen.findByTestId('feedback-prompt')
    expect(box.getAttribute('role')).toBe('dialog')
    await user.click(within(box).getByRole('button', { name: 'Loving it' }))
    await user.click(within(box).getByRole('button', { name: 'Send' }))
    expect((await screen.findByTestId('feedback-thanks')).textContent).toContain('Thank you')
    await user.click(screen.getByTestId('feedback-thanks-close'))
    expect(screen.queryByTestId('feedback-thanks')).toBeNull()
  })
})
