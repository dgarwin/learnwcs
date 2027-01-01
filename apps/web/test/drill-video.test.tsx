// Drills are video-based: the drill page and the player show the drill's video.
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

  it('an Instagram drill plays in Instagram’s own embed, with a way to open it there', async () => {
    const client = createFakeClient()
    client.db.items.it_rio_anchor = { ...client.db.items.it_rio_anchor, url: 'https://www.instagram.com/reel/Cabc123/', provider: 'instagram' }
    renderApp('/c/it_rio_anchor', client)
    const video = await screen.findByTestId('drill-video')
    expect(video.querySelector('iframe')?.getAttribute('src')).toBe('https://www.instagram.com/reel/Cabc123/embed/')
    expect(within(video).getByRole('link', { name: /Open in Instagram/ }).getAttribute('href')).toBe('https://www.instagram.com/reel/Cabc123/')
  })

  it('a Google Drive file shows its preview; a photo shows in the app; a Photos album and any other page are a card that opens them', async () => {
    const client = createFakeClient()
    const at = (url: string) => { client.db.items.it_rio_anchor = { ...client.db.items.it_rio_anchor, url } }
    at('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view')
    const { unmount } = renderApp('/c/it_rio_anchor', client)
    let video = await screen.findByTestId('drill-video')
    expect(video.dataset.provider).toBe('drive')
    expect(video.querySelector('iframe')?.getAttribute('src')).toBe('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview')
    expect(within(video).getByRole('link', { name: /Open in Google Drive/ })).toBeTruthy()
    unmount()

    at('https://lh3.googleusercontent.com/pw/AP1GczAbc=w1200')
    const two = renderApp('/c/it_rio_anchor', client)
    video = await screen.findByTestId('drill-video')
    expect(within(video).getByRole('img').getAttribute('src')).toBe('https://lh3.googleusercontent.com/pw/AP1GczAbc=w1200')
    two.unmount()

    at('https://photos.app.goo.gl/AbCdEf123')
    const three = renderApp('/c/it_rio_anchor', client)
    video = await screen.findByTestId('drill-video')
    expect(video.querySelector('iframe, img')).toBeNull()
    expect(within(video).getByRole('link', { name: /Open in Google Photos/ }).getAttribute('href')).toBe('https://photos.app.goo.gl/AbCdEf123')
    three.unmount()

    at('https://wcs.example.com/notes')
    renderApp('/c/it_rio_anchor', client)
    video = await screen.findByTestId('drill-video')
    expect(within(video).getByRole('link', { name: /Open in wcs.example.com/ }).getAttribute('href')).toBe('https://wcs.example.com/notes')
  })

  it('a drill with no video yet says so; its owner can add one', async () => {
    renderApp('/c/it_me_frame')
    const video = await screen.findByTestId('drill-video')
    expect(video.textContent).toContain('No video or link for this drill yet.')
    expect((await within(video).findByRole('link', { name: 'Add a link' })).getAttribute('href')).toBe('/library/add?edit=it_me_frame')
  })

  it('someone else’s drill with no video has no "Add a link" link', async () => {
    renderApp('/c/it_rio_sugar')
    const video = await screen.findByTestId('drill-video')
    expect(within(video).queryByRole('link')).toBeNull()
  })

  it('the player starts with the video in place of the instructions (a button switches); the camera waits for Start', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_anchor', withVideo())
    const current = await screen.findByTestId('current-drill')
    expect(current.textContent).toContain('Anchor triple, 8 counts')
    expect((await screen.findByTestId('drill-video')).querySelector('iframe')).toBeTruthy()
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    await user.click(screen.getByTestId('tab-instructions'))
    expect(screen.queryByTestId('drill-video')).toBeNull()
    expect(current.textContent).toContain('keep your weight back')
    await user.click(screen.getByTestId('tab-video'))
    expect(screen.getByTestId('drill-video')).toBeTruthy()
    expect(screen.queryByTestId('beat-badge')).toBeNull()
    expect(screen.queryByText(/BPM/)).toBeNull()
  })

  it('without a video, the player starts with the instructions, then Start and Skip; Complete once started', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    const current = await screen.findByTestId('current-drill')
    expect(current.textContent).toContain('Feel the stretch build')
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(screen.queryByTestId('drill-video')).toBeNull()
    expect(screen.queryByTestId('tab-video')).toBeNull()
    expect(screen.getByTestId('screen-start').textContent).toBe('Start')
    expect(screen.getByTestId('player-skip').textContent).toBe('Skip')
    expect(screen.queryByTestId('player-next')).toBeNull()
    await user.click(screen.getByTestId('screen-start'))
    expect(screen.getByTestId('player-next').textContent).toContain('Complete')
  })

  it('an old video item reads as a drill again', async () => {
    const client = createFakeClient()
    client.db.items.it_old = { ...client.db.items.it_me_frame, type: 'video', title: 'Old anchor video', url: 'https://www.youtube.com/watch?v=TESTVIDEO01', provider: 'youtube' }
    renderApp('/c/it_old', client)
    expect((await screen.findByTestId('content-title')).textContent).toBe('Old anchor video')
    expect((await screen.findByTestId('drill-video')).dataset.provider).toBe('youtube')
  })
})
