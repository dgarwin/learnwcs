// GET /song: a Spotify song's name from Spotify's oEmbed, kept once looked up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.ts'
import { forgetSongs } from '../src/routes/song.ts'

const URL_ = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
const make = (impl: (u: string) => Promise<Response>) => {
  const fetch = vi.fn((u: string | URL | Request) => impl(String(u)))
  return { fetch, app: createApp({ version: 'test', log: () => {}, fetch: fetch as unknown as typeof globalThis.fetch }) }
}

describe('GET /song', () => {
  beforeEach(() => forgetSongs())

  it('gives the name, without signing in, and asks Spotify only once', async () => {
    const { app, fetch } = make(async () => Response.json({ title: 'Never Gonna Give You Up' }))
    for (let i = 0; i < 2; i++) {
      const res = await app.request(`/song?url=${encodeURIComponent(URL_)}`)
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ title: 'Never Gonna Give You Up' })
      expect(res.headers.get('cache-control')).toContain('max-age=86400')
    }
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(String(fetch.mock.calls[0][0])).toBe(`https://open.spotify.com/oembed?url=${encodeURIComponent(URL_)}`)
  })

  it('null when Spotify fails or says nothing', async () => {
    const { app } = make(async () => new Response('no', { status: 404 }))
    expect(await (await app.request(`/song?url=${encodeURIComponent(URL_)}`)).json()).toEqual({ title: null })
    forgetSongs()
    const down = make(async () => { throw new Error('down') })
    expect(await (await down.app.request(`/song?url=${encodeURIComponent(URL_)}`)).json()).toEqual({ title: null })
  })

  it('only Spotify song links', async () => {
    const { app, fetch } = make(async () => Response.json({ title: 'x' }))
    const res = await app.request(`/song?url=${encodeURIComponent('https://evil.example/track/4uLU6hMCjMI75M1A2tKUQC')}`)
    expect(res.status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })
})
