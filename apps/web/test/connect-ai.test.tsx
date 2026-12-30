// Settings › Connect an AI: make a key (shown once, with how to add it to
// Claude), see it listed by name and last 4, and revoke it.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

describe('Connect an AI', () => {
  it('is in Settings', async () => {
    renderApp('/settings', createFakeClient())
    expect((await screen.findByTestId('settings-ai')).getAttribute('href')).toBe('/settings/ai')
  })

  it('makes a key, shows it once with the Claude setup, lists it, and revokes it', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderApp('/settings/ai', client)
    await screen.findByTestId('ai-about')
    const name = screen.getByTestId('ai-key-name')
    await user.clear(name)
    await user.type(name, 'My Claude')
    await user.click(screen.getByTestId('ai-make-key'))

    const key = (await screen.findByTestId('ai-key')).textContent!
    expect(key).toMatch(/^wcs_/)
    expect(screen.getByTestId('ai-url-key').textContent).toBe(`${location.origin}/api/mcp?key=${key}`)
    expect(screen.getByTestId('ai-cli').textContent).toBe(`claude mcp add --transport http wcs-trainer ${location.origin}/api/mcp --header "Authorization: Bearer ${key}"`)
    const list = await screen.findByTestId('ai-keys')
    expect(within(list).getByText('My Claude')).toBeTruthy()

    // Done: the key isn't shown again, only its last 4.
    await user.click(screen.getByTestId('ai-done'))
    expect(screen.queryByTestId('ai-key')).toBeNull()
    expect(screen.getByTestId('ai-keys').textContent).not.toContain(key)
    expect(screen.getByTestId('ai-keys').textContent).toContain(`…${key.slice(-4)}`)

    await user.click(screen.getByTestId('ai-revoke'))
    await user.click(await screen.findByTestId('confirm-ok'))
    await waitFor(() => expect(screen.queryByTestId('ai-keys')).toBeNull())
    expect(await client.apiKeys()).toEqual([])
  })
})
