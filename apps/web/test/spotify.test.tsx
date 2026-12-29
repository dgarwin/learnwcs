// A drill's song: a Spotify link, tidied when saved, played from the player.
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { parseSong } from '../src/media/spotify.ts'
import { emptyForm, validateForm } from '../src/features/library/addContentForm.ts'
import { sharedDrill } from '../src/features/shared/links.ts'
import { renderApp } from './render.tsx'

const ID = '4uLU6hMCjMI75M1A2tKUQC'

describe('a song link', () => {
  it('takes what Spotify’s Share gives you and keeps the plain link', () => {
    expect(parseSong(`https://open.spotify.com/track/${ID}?si=abc123`)).toEqual({ kind: 'track', url: `https://open.spotify.com/track/${ID}` })
    expect(parseSong(`https://open.spotify.com/intl-de/playlist/${ID}`)?.url).toBe(`https://open.spotify.com/playlist/${ID}`)
    expect(parseSong(`spotify:album:${ID}`)?.url).toBe(`https://open.spotify.com/album/${ID}`)
    expect(parseSong(`https://open.spotify.com/embed/track/${ID}`)?.url).toBe(`https://open.spotify.com/track/${ID}`)
    for (const bad of ['', 'hello', `http://open.spotify.com/track/${ID}`, `https://evil.example/track/${ID}`, `https://open.spotify.com/artist/${ID}`, 'https://open.spotify.com/track/short']) {
      expect(parseSong(bad)).toBeNull()
    }
  })

  it('is optional on a drill; one that isn’t Spotify says how to get one', () => {
    const ok = validateForm({ ...emptyForm(), title: 'Anchor', song: `https://open.spotify.com/track/${ID}?si=x` })
    expect(ok.ok && ok.input.song).toBe(`https://open.spotify.com/track/${ID}`)
    const none = validateForm({ ...emptyForm(), title: 'Anchor' })
    expect(none.ok && none.input).not.toHaveProperty('song')
    const bad = validateForm({ ...emptyForm(), title: 'Anchor', song: 'https://youtu.be/x' })
    expect(!bad.ok && bad.errors.song).toMatch(/Copy link/)
  })

  it('goes along when the drill is shared', () => {
    expect(sharedDrill({ title: 'A', song: `https://open.spotify.com/track/${ID}` })).toEqual({ title: 'A', song: `https://open.spotify.com/track/${ID}` })
    expect(sharedDrill({ title: 'A', song: 'https://evil.example/x' })).toEqual({ title: 'A' })
  })
})

describe('in the player', () => {
  it('a drill with a song plays it in Spotify', async () => {
    const client = createFakeClient()
    client.db.items.it_rio_sugar.song = `https://open.spotify.com/track/${ID}`
    renderApp('/train/play?item=it_rio_sugar', client)
    const a = await screen.findByTestId('spotify-open')
    await waitFor(() => expect(a.getAttribute('href')).toBe(`https://open.spotify.com/track/${ID}`))
    // By the song's name.
    await waitFor(() => expect(a.textContent).toBe('Practice song'))
    expect(a.getAttribute('aria-label')).toBe('Play Practice song in Spotify')
    expect(a.getAttribute('target')).toBe('_blank')
  })

  it('a drill without one has no Spotify button', async () => {
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('current-drill')
    expect(screen.queryByTestId('spotify-open')).toBeNull()
  })

  it('you add one on the drill form, and the drill page links to it', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library/add')
    await user.type(await screen.findByLabelText('Name'), 'Song drill')
    await user.type(screen.getByTestId('drill-song-url'), `https://open.spotify.com/track/${ID}?si=abc`)
    await user.click(screen.getByRole('button', { name: 'Add drill' }))
    await waitFor(() => expect(Object.values(client.db.items).find((x) => x.title === 'Song drill')?.song).toBe(`https://open.spotify.com/track/${ID}`))
    const id = Object.entries(client.db.items).find(([, x]) => x.title === 'Song drill')![0]
    await router.navigate(`/c/${id}`)
    const song = await screen.findByTestId('drill-song')
    expect(song.getAttribute('href')).toBe(`https://open.spotify.com/track/${ID}`)
    await waitFor(() => expect(song.textContent).toContain('♪ Practice song'))
  })
})
