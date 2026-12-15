// The Reminders push toggle is the one place that asks for notification
// permission. In a build without Firebase config it explains and stays off.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './render.tsx'

afterEach(() => vi.unstubAllGlobals())

describe('Reminders push toggle', () => {
  it("doesn't ask for permission just by opening the screen", async () => {
    const request = vi.fn()
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: request })
    renderApp('/settings/reminders')
    await screen.findByRole('switch', { name: 'Push notifications' })
    expect(request).not.toHaveBeenCalled()
  })

  it('without Firebase config: explains, stays off, never prompts', async () => {
    const request = vi.fn()
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: request })
    const { client } = renderApp('/settings/reminders')
    const toggle = (await screen.findByRole('switch', { name: 'Push notifications' })) as HTMLInputElement
    const register = vi.spyOn(client, 'registerPush')
    // The seed has push on: turning it off asks nothing.
    if (toggle.getAttribute('aria-checked') === 'true') {
      await userEvent.click(toggle)
      await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
    }
    await userEvent.click(toggle)
    const note = await screen.findByTestId('push-note')
    expect(note.textContent).toContain('isn’t switched on')
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
    expect(request).not.toHaveBeenCalled()
    expect(register).not.toHaveBeenCalled()
  })
})
