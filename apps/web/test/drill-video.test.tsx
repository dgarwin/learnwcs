// Drills are video-based: the drill page and the player show the drill's video.
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createFakeClient } from '../src/data/fake.ts'
import { renderApp } from './render.tsx'

function withVideo() {
  const client = createFakeClient()
  client.db.items.it_rio_anchor = { ...client.db.items.it_rio_anchor, url: 'https://www.youtube.com/shorts/TESTVIDEO01', provider: 'youtube' }
  return client
}

describe('drill videos', () => {
  it('the drill page plays a YouTube video in the app', async () => {
    renderApp('/c/it_rio_anchor', withVideo())
    const video = await screen.findByTestId('drill-video')
    expect(video.dataset.provider).toBe('youtube')
    const frame = video.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/TESTVIDEO01?playsinline=1&rel=0')
    expect(frame.getAttribute('sandbox')).toContain('allow-scripts')
    expect(frame.title).toBe('Anchor triple, 8 counts (video)')
  })

  it('an Instagram drill opens in Instagram', async () => {
    const client = createFakeClient()
    client.db.items.it_rio_anchor = { ...client.db.items.it_rio_anchor, url: 'https://www.instagram.com/reel/Cabc123/', provider: 'instagram' }
    renderApp('/c/it_rio_anchor', client)
    const video = await screen.findByTestId('drill-video')
    expect(within(video).getByRole('link', { name: /Watch on Instagram/ }).getAttribute('href')).toBe('https://www.instagram.com/reel/Cabc123/')
  })

  it('a drill with no video yet says so; its owner can add one', async () => {
    renderApp('/c/it_me_frame')
    const video = await screen.findByTestId('drill-video')
    expect(video.textContent).toContain('No video for this drill yet.')
    expect((await within(video).findByRole('link', { name: 'Add a video' })).getAttribute('href')).toBe('/library/add?edit=it_me_frame')
  })

  it('someone else’s drill with no video has no "Add a video" link', async () => {
    renderApp('/c/it_rio_sugar')
    const video = await screen.findByTestId('drill-video')
    expect(within(video).queryByRole('link')).toBeNull()
  })

  it('the player shows the video while the drill runs, and no beat badge or practice track', async () => {
    renderApp('/train/play?item=it_rio_anchor', withVideo())
    const current = await screen.findByTestId('current-drill')
    expect(current.textContent).toContain('Anchor triple, 8 counts')
    expect((await screen.findByTestId('drill-video')).querySelector('iframe')).toBeTruthy()
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(screen.queryByTestId('beat-badge')).toBeNull()
    expect(screen.queryByText(/BPM/)).toBeNull()
  })

  it('without a video, the player shows the camera, off until you tap Record', async () => {
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('current-drill')
    expect(await screen.findByTestId('drill-camera')).toBeTruthy()
    expect(screen.queryByTestId('drill-video')).toBeNull()
    expect(screen.getByRole('button', { name: /Record my run/ })).toBeTruthy()
  })

  it('an old video item reads as a drill again', async () => {
    const client = createFakeClient()
    client.db.items.it_old = { ...client.db.items.it_me_frame, type: 'video', title: 'Old anchor video', url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube' }
    renderApp('/c/it_old', client)
    expect((await screen.findByTestId('content-title')).textContent).toBe('Old anchor video')
    expect((await screen.findByTestId('drill-video')).dataset.provider).toBe('youtube')
  })
})
