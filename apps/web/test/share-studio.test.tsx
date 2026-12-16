// /share/studio: Story, Save image and More… all work.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './render.tsx'

describe('share your studio', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete (navigator as { share?: unknown }).share
  })

  it('More… shares the profile link, and Save image downloads the picture', async () => {
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { status: 200 })))
    const user = userEvent.setup()
    renderApp('/share/studio')
    const more = await screen.findByTestId('share-more')
    await waitFor(() => expect((more as HTMLButtonElement).disabled).toBe(false))

    await user.click(more)
    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringMatching(/\/u\/[a-z0-9_]+$/) })))
    expect(screen.getByTestId('share-outcome').textContent).toBe('Link shared.')

    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getByTestId('share-save'))
    await waitFor(() => expect(clicked).toHaveBeenCalled())
    expect(screen.getByTestId('share-outcome').textContent).toMatch(/^Saved/)
  })
})
