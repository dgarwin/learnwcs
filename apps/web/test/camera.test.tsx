// The player's screen: your camera, always recording your run, and with it
// running a replay of you N seconds behind if you like. It asks for the camera
// only on Start; Start, Pause and Resume are one button; a take ends with its
// drill (or Stop) and is saved to the phone.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fileName } from '../src/features/training/camera.ts'
import { renderApp } from './render.tsx'
import { clampDelay, DelayBuffer, delayLabel } from '../src/features/training/delay.ts'

class FakeRecorder {
  static isTypeSupported = (m: string) => m === 'video/webm'
  static made: FakeRecorder[] = []
  state: 'inactive' | 'recording' | 'paused' = 'inactive'
  mimeType: string
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onpause: (() => void) | null = null
  onresume: (() => void) | null = null
  constructor(_s: unknown, o?: { mimeType?: string }) {
    this.mimeType = o?.mimeType ?? ''
    FakeRecorder.made.push(this)
  }
  start() { this.state = 'recording' }
  pause() { this.state = 'paused'; this.onpause?.() }
  resume() { this.state = 'recording'; this.onresume?.() }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['frames'], { type: 'video/webm' }) })
    this.onstop?.()
  }
}

let tracks: { stop: ReturnType<typeof vi.fn> }[]
let applyConstraints: ReturnType<typeof vi.fn>
let getUserMedia: ReturnType<typeof vi.fn>
let downloads: string[]

beforeEach(() => {
  localStorage.clear() // the switches are remembered: each test starts from the defaults
  FakeRecorder.made = []
  tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
  applyConstraints = vi.fn(async () => {})
  const video = { ...tracks[0], getCapabilities: () => ({ zoom: { min: 0.5, max: 5, step: 0.1 } }), applyConstraints }
  getUserMedia = vi.fn(async () => ({ getTracks: () => tracks, getVideoTracks: () => [video] }))
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  URL.createObjectURL = vi.fn(() => 'blob:take')
  downloads = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (this.download) downloads.push(this.download.toLowerCase().includes('sugar') ? 'sugar' : this.download)
  })
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('recording your run', () => {
  it('asks for the camera only on Start; Pause and Resume are on the camera, no Stop; finishing keeps the take', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('screen-start')
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(getUserMedia).not.toHaveBeenCalled()

    await user.click(screen.getByTestId('screen-start'))
    expect(await screen.findByTestId('drill-camera')).toBeTruthy()
    const run = screen.getByTestId('screen-run')
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true }))
    expect(await screen.findByTestId('camera-rec')).toBeTruthy()
    expect(FakeRecorder.made[0].mimeType).toBe('video/webm')
    // No fixed size (phones crop to fit one), and zoomed all the way out.
    expect(getUserMedia.mock.calls[0][0].video).toEqual({ facingMode: 'user' })
    expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 0.5 }] })

    expect(run.textContent).toContain('Pause')
    await user.click(run)
    expect(FakeRecorder.made[0].state).toBe('paused')
    expect(run.textContent).toContain('Resume')
    // Paused: no red dot, no words, just the time.
    expect(screen.queryByTestId('camera-rec-dot')).toBeNull()
    expect(screen.getByTestId('camera-rec').textContent).toMatch(/^0:\d\d$/)
    await user.click(run)
    expect(FakeRecorder.made[0].state).toBe('recording')
    expect(run.textContent).toContain('Pause')
    expect(screen.getByTestId('camera-rec-dot')).toBeTruthy()

    // Pause sits on the camera itself, where Stop was; there's no Stop.
    expect(screen.getByTestId('drill-camera').contains(run)).toBe(true)
    expect(screen.queryByRole('button', { name: /Stop/ })).toBeNull()
    // The previous-drill button stays at the bottom.
    expect(screen.getByRole('button', { name: 'Previous drill' })).toBeTruthy()

    // Flipping the camera ends a take: it's listed, saved to the phone as it ended (a download here).
    await user.click(screen.getByRole('button', { name: 'Use the back camera' }))
    await user.click(await screen.findByTestId('tab-takes'))
    const list = await screen.findByTestId('take-list')
    expect(within(list).getByText('Take 1')).toBeTruthy()
    await waitFor(() => expect(downloads).toEqual(['sugar']))
    expect(within(list).getByTestId('take-saved').textContent).toContain('Saved to your phone')
    expect(within(list).getByRole('button', { name: 'Save' })).toBeTruthy()
    await user.click(within(list).getByRole('button', { name: 'Watch' }))
    expect(screen.getByTestId('camera-take')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to camera' }))
    expect(screen.queryByTestId('camera-take')).toBeNull()
    // Named for the drill and when the take started.
    expect(fileName({ title: 'Quick practice', at: new Date(2026, 11, 31, 14, 32, 5).getTime(), blob: new Blob([], { type: 'video/mp4' }) })).toBe('quick-practice-2026-12-31-14-32-05.mp4')

    await user.click(screen.getByTestId('player-next'))
    // Finished: the camera itself off, and the second take saved too.
    await screen.findByTestId('screen-session-done')
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
    await waitFor(() => expect(downloads).toEqual(['sugar', 'sugar']))
  })

  it('flips between the front and back camera while recording, and remembers it', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    const cam = await screen.findByTestId('drill-camera')
    expect(getUserMedia.mock.calls[0][0].video).toEqual({ facingMode: 'user' })
    expect(cam.querySelector('video.is-mirrored')).toBeTruthy()
    // The other camera straight away; the take so far is saved, and a new one starts.
    await user.click(screen.getByRole('button', { name: 'Use the back camera' }))
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2))
    expect(getUserMedia.mock.calls[1][0].video).toEqual({ facingMode: 'environment' })
    expect(localStorage.getItem('8bit.cameraFacing')).toBe('environment')
    expect(FakeRecorder.made[0].state).toBe('inactive')
    await waitFor(() => expect(FakeRecorder.made[1]?.state).toBe('recording'))
    // The back camera isn't mirrored.
    await waitFor(() => expect(screen.getByTestId('drill-camera').querySelector('video.is-mirrored')).toBeNull())
  })

  it('full screen: the camera fills the screen with Pause on it, and Exit or Escape leaves', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    const cam = await screen.findByTestId('drill-camera')
    expect(cam.className).not.toContain('is-full')

    await user.click(screen.getByTestId('camera-full'))
    expect(cam.className).toContain('is-full')
    expect(screen.getByRole('dialog', { name: 'Camera, full screen' })).toBe(cam)
    expect(screen.queryByTestId('camera-full')).toBeNull()
    const run = within(cam).getByTestId('screen-run')
    expect(run.textContent).toContain('Pause')
    await user.click(run)
    expect(FakeRecorder.made[0].state).toBe('paused')
    expect(run.textContent).toContain('Resume')

    await user.click(screen.getByTestId('camera-full-exit'))
    expect(cam.className).not.toContain('is-full')
    await user.click(screen.getByTestId('camera-full'))
    await user.keyboard('{Escape}')
    expect(cam.className).not.toContain('is-full')
    expect(document.body.classList.contains('cam-full-open')).toBe(false)
  })

  it('finishing while recording saves the take to the phone and turns the camera off; saved, the done screen doesn’t list it', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByTestId('player-next'))
    await screen.findByTestId('rate-drills')
    expect(downloads).toEqual(['sugar'])
    expect(screen.queryByTestId('done-takes')).toBeNull()
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
  })

  it('a take whose save was cancelled is listed on the done screen, to save', async () => {
    // An iPhone: the share sheet, and they close it.
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    Object.assign(navigator, { canShare: () => true, share: () => Promise.reject(Object.assign(new Error('no'), { name: 'AbortError' })) })
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByTestId('player-next'))
    const takes = await screen.findByTestId('done-takes')
    expect(takes.textContent).toContain('Your videos')
    expect(takes.textContent).toContain('Sugar push')
    Reflect.deleteProperty(navigator, 'canShare')
    Reflect.deleteProperty(navigator, 'share')
  })

  it('a blocked camera says how to allow it', async () => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    expect((await screen.findByRole('alert')).textContent).toContain('camera is blocked')
  })

})

describe('the camera is always a recording; Delay turns on and off while it runs', () => {
  it('Start recording is the only start: the red dot, REC in the badge, and no Record switch or camera alone', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    const start = await screen.findByTestId('screen-start')
    expect(start.textContent).toContain('Start recording')
    expect(start.querySelector('.cam-dot')).toBeTruthy()
    // Before the camera's on: no switches.
    expect(screen.queryByTestId('mode-record')).toBeNull()
    expect(screen.queryByTestId('mode-delay')).toBeNull()
    await user.click(start)
    const cam = await screen.findByTestId('drill-camera')
    expect((await screen.findByTestId('camera-rec')).textContent).toMatch(/^0:\d\d$/)
    expect(screen.getByTestId('camera-rec-dot')).toBeTruthy()
    expect(cam.className).toContain('is-recording')
    expect(screen.queryByTestId('mode-record')).toBeNull()
    expect(screen.getByTestId('mode-delay')).toBeTruthy()
  })

  it('Delay on and off while recording, without cutting the take; 10 s to 3 min in 10 s steps, remembered', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByTestId('mode-delay'))
    expect(screen.getByTestId('mode-delay').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('replay-canvas')).toBeTruthy()
    expect(screen.getByTestId('camera-rec').textContent).toMatch(/^0:\d\d · Replay in \d+s/)
    expect(FakeRecorder.made).toHaveLength(1)
    expect(FakeRecorder.made[0].state).toBe('recording')
    expect(screen.getByTestId('delay-value').textContent).toBe('30s')
    const less = screen.getByRole('button', { name: '10 seconds less' })
    const more = screen.getByRole('button', { name: '10 seconds more' })
    await user.click(less)
    await user.click(less)
    expect(screen.getByTestId('delay-value').textContent).toBe('10s')
    expect((less as HTMLButtonElement).disabled).toBe(true)
    for (let i = 0; i < 20; i++) await user.click(more)
    expect(screen.getByTestId('delay-value').textContent).toBe('3:00')
    expect((more as HTMLButtonElement).disabled).toBe(true)
    await user.click(less)
    // Off again: the take carries on.
    await user.click(screen.getByTestId('mode-delay'))
    expect(screen.queryByTestId('replay-canvas')).toBeNull()
    expect(FakeRecorder.made).toHaveLength(1)
    expect(FakeRecorder.made[0].state).toBe('recording')
    unmount()

    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    // Off to begin with, at the delay you set last.
    expect(screen.getByTestId('mode-delay').getAttribute('aria-pressed')).toBe('false')
    await user.click(screen.getByTestId('mode-delay'))
    expect(screen.getByTestId('delay-value').textContent).toBe('2:50')
  })

  it('the camera goes off with the drill: the take is saved, and the next drill starts with Start recording', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mix=' + encodeURIComponent('i.it_rio_sugar.60,i.it_rio_anchor.60'))
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByTestId('player-next'))
    await waitFor(() => expect(FakeRecorder.made[0].state).toBe('inactive'))
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(await screen.findByTestId('screen-start')).toBeTruthy()
    await waitFor(() => expect(downloads).toEqual(['sugar']))
  })

  it('Exit partway: the take isn’t saved', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByTestId('confirm-ok'))
    await waitFor(() => expect(FakeRecorder.made[0].state).toBe('inactive'))
    expect(downloads).toEqual([])
  })

  it('a browser that can’t record can’t start the camera', async () => {
    vi.stubGlobal('MediaRecorder', undefined)
    renderApp('/train/play?item=it_rio_sugar')
    const start = await screen.findByTestId('screen-start')
    expect((start as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/can’t record from the camera/)).toBeTruthy()
    await act(async () => {})
  })
})

describe('the replay buffer', () => {
  it('the buffer hands back the frame from N seconds ago and lets older ones go', () => {
    const b = new DelayBuffer<string>()
    expect(b.at(1000, 500)).toBeNull()
    for (let t = 0; t <= 3000; t += 100) b.push(t, `f${t}`)
    expect(b.at(1000, 2000)).toBeNull()
    expect(b.at(2550, 1000)).toBe('f1500')
    expect(b.size).toBe(31 - 15)
    expect(b.at(3000, 1000)).toBe('f2000')
  })

  it('delays are whole 10 s steps from 10 s to 3 min', () => {
    expect([clampDelay(0), clampDelay(44), clampDelay(46), clampDelay(999), clampDelay(Number.NaN)]).toEqual([10, 40, 50, 180, 30])
    expect([delayLabel(10), delayLabel(60), delayLabel(130)]).toEqual(['10s', '1:00', '2:10'])
  })
})

describe('the drill while you record', () => {
  it('a drill with a video shows it first; recording, its instructions, with the video a tap away', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_tutorial')
    await waitFor(() => expect(screen.getByTestId('tab-video').getAttribute('aria-selected')).toBe('true'))
    await user.click(screen.getByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    expect(screen.getByTestId('tab-instructions').getAttribute('aria-selected')).toBe('true')
    await user.click(screen.getByTestId('tab-video'))
    expect(screen.getByTestId('drill-video')).toBeTruthy()
  })
})

describe('the drill’s video while you record: picture in picture', () => {
  it('its tab floats the video in its own window, and closes it again', async () => {
    let pipEl: HTMLVideoElement | null = null
    Object.defineProperty(document, 'pictureInPictureEnabled', { value: true, configurable: true })
    Object.defineProperty(document, 'pictureInPictureElement', { get: () => pipEl, configurable: true })
    const request = vi.fn(function (this: HTMLVideoElement) {
      const v = this as HTMLVideoElement
      pipEl = v
      v.dispatchEvent(new Event('enterpictureinpicture'))
      return Promise.resolve({} as PictureInPictureWindow)
    })
    const exit = vi.fn(() => {
      const v = pipEl
      pipEl = null
      v?.dispatchEvent(new Event('leavepictureinpicture'))
      return Promise.resolve()
    })
    HTMLVideoElement.prototype.requestPictureInPicture = request
    document.exitPictureInPicture = exit
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})

    const user = userEvent.setup()
    renderApp('/train/play?item=it_tutorial')
    await screen.findByTestId('drill-video')
    // Not recording: the video shows in the player, as before.
    expect(screen.getByTestId('tab-video').getAttribute('role')).toBe('tab')
    await user.click(screen.getByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    const tab = screen.getByTestId('tab-video')
    expect(tab.getAttribute('role')).toBeNull()
    expect(screen.queryByTestId('drill-video')).toBeNull()
    await user.click(tab)
    expect(request).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('tab-video').textContent).toBe('✕ Close video'))
    // The instructions stay in the player.
    expect(screen.getByText(/You got here through Smart practice/)).toBeTruthy()
    await user.click(screen.getByTestId('tab-video'))
    expect(exit).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByTestId('tab-video').textContent).toContain('⧉'))
    Reflect.deleteProperty(document, 'pictureInPictureEnabled')
    Reflect.deleteProperty(document, 'pictureInPictureElement')
  })
})
