import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { playlistUrl, spotifyEmbed } from '../src/media/spotify.ts'
import { renderApp } from './render.tsx'

const SPOTIFY = 'https://open.spotify.com/intl-de/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc'

describe('playlist links', () => {
  it('tidies Spotify links and keeps any other https link', () => {
    expect(playlistUrl(SPOTIFY)).toBe('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M')
    expect(spotifyEmbed(playlistUrl(SPOTIFY))).toBe('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M')
    expect(playlistUrl('https://music.youtube.com/playlist?list=PL1')).toBe('https://music.youtube.com/playlist?list=PL1')
    expect(spotifyEmbed('https://music.youtube.com/playlist?list=PL1')).toBeNull()
    expect(playlistUrl('http://example.com/x')).toBeNull()
    expect(playlistUrl('not a link')).toBeNull()
  })
})

describe('playlists in the library', () => {
  it('adds a Spotify playlist from + Add; it lists as Music, plays on its page, and isn’t on Practice', async () => {
    const user = userEvent.setup()
    const c = createFakeClient()
    const { router } = renderApp('/library', c)
    await user.click(await screen.findByTestId('library-add'))
    await user.click(screen.getByTestId('library-add-playlist'))
    await user.click(await screen.findByTestId('playlist-save'))
    expect(screen.getByText('Paste a link that starts with https://')).toBeTruthy()
    await user.type(screen.getByTestId('playlist-link'), SPOTIFY)
    expect(screen.getByTestId('playlist-preview').getAttribute('src')).toBe('https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M')
    await user.type(screen.getByTestId('playlist-name'), 'Slow songs')
    await user.click(screen.getByTestId('playlist-save'))
    expect(await screen.findByTestId('playlist-player')).toBeTruthy()
    expect(screen.getByTestId('content-title').textContent).toBe('Slow songs')
    const id = router.state.location.pathname.split('/').pop()!
    expect((await c.library()).find((l) => l.id === id)?.item?.type).toBe('playlist')

    await router.navigate('/library')
    const row = await screen.findByTestId(`lib-${id}`)
    expect(row.querySelector('.lib-kind')?.textContent).toBe('Music')
    await router.navigate('/train/practice')
    await screen.findByTestId('screen-train-practice')
    await waitFor(() => expect(screen.queryByTestId(`pick-${id}`)).toBeNull())
  })

  it('any other link opens in its own app', async () => {
    const c = createFakeClient()
    const it = await c.saveItem({ type: 'playlist', url: 'https://music.youtube.com/playlist?list=PL1', title: 'Bop list', tags: [], inStudio: false, visibility: 'private' })
    renderApp(`/c/${it.id}`, c)
    const open = await screen.findByTestId('playlist-open')
    expect(open.getAttribute('href')).toBe('https://music.youtube.com/playlist?list=PL1')
    expect(screen.queryByTestId('playlist-player')).toBeNull()
    expect(within(screen.getByTestId('screen-content')).getByRole('button', { name: /Delete/ })).toBeTruthy()
  })
})
