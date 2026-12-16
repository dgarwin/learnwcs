// /share/studio: Share opens the share sheet with your link (and the picture
// where it can); Save image downloads the picture.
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

  it('Share opens the share sheet with your profile link; Save image downloads the picture', async () => {
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), { status: 200 })))
    const user = userEvent.setup()
    renderApp('/share/studio')
    const btn = await screen.findByTestId('share-sheet')
    expect(btn.textContent).toBe('Share')
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByText('Story')).toBeNull()
    expect(screen.queryByText('More…')).toBeNull()

    await user.click(btn)
    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringMatching(/\/u\/[a-z0-9_]+$/) })))
    await waitFor(() => expect(screen.getByTestId('share-outcome').textContent).toMatch(/^(Shared|Link shared)/))

    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getByTestId('share-save'))
    await waitFor(() => expect(clicked).toHaveBeenCalled())
    expect(screen.getByTestId('share-outcome').textContent).toMatch(/^Saved/)
  })
})
