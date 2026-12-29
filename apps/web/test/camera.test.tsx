// The player's screen: your camera, either recording your run or replaying you
// N seconds behind. It asks for the camera only on Start; Start, Pause and
// Resume are one button; a take ends with its drill and is listed to save.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('recording your run', () => {
  it('asks for the camera only on Start; Start, Pause and Resume are one button; Stop keeps a take', async () => {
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
    expect(screen.getByTestId('camera-rec').textContent).toContain('PAUSED')
    await user.click(run)
    expect(FakeRecorder.made[0].state).toBe('recording')
    expect(run.textContent).toContain('Pause')

    await user.click(screen.getByTestId('camera-stop'))
    // Stopped: back to the drill, with Start recording again, and the camera itself off.
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
    expect(screen.getByTestId('screen-start')).toBeTruthy()
    await user.click(await screen.findByTestId('tab-takes'))
    const list = await screen.findByTestId('take-list')
    expect(within(list).getByText('Take 1')).toBeTruthy()
    expect(within(list).getByRole('button', { name: 'Save' })).toBeTruthy()
    await user.click(within(list).getByRole('button', { name: 'Watch' }))
    expect(screen.getByTestId('camera-take')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByTestId('camera-take')).toBeNull()
  })

  it('the red dot is only for recording: not on Start for a replay or the camera alone, nor in their badge', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    const start = await screen.findByTestId('screen-start')
    expect(start.querySelector('.cam-dot')).toBeTruthy()
    await user.click(screen.getByTestId('mode-record'))
    expect(start.querySelector('.cam-dot')).toBeNull()
    await user.click(screen.getByTestId('mode-delay'))
    expect(start.querySelector('.cam-dot')).toBeNull()
    await user.click(start)
    const cam = await screen.findByTestId('drill-camera')
    expect(cam.querySelector('.cam-dot')).toBeNull()
    expect(cam.className).not.toContain('is-recording')
  })

  it('flips between the front and back camera, before starting and while running, and remembers it', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    const flip = await screen.findByTestId('mode-flip')
    expect(flip.textContent).toContain('Front')
    await user.click(flip)
    expect(flip.textContent).toContain('Back')
    expect(localStorage.getItem('8bit.cameraFacing')).toBe('environment')

    await user.click(screen.getByTestId('screen-start'))
    const cam = await screen.findByTestId('drill-camera')
    expect(getUserMedia.mock.calls[0][0].video).toEqual({ facingMode: 'environment' })
    // The back camera isn't mirrored.
    expect(cam.querySelector('video.is-mirrored')).toBeNull()

    // While running: the other camera straight away, and the take so far is kept.
    await user.click(screen.getByRole('button', { name: 'Use the front camera' }))
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2))
    expect(getUserMedia.mock.calls[1][0].video).toEqual({ facingMode: 'user' })
    expect(FakeRecorder.made[0].state).toBe('inactive')
    expect(await screen.findByTestId('drill-camera')).toBeTruthy()
    await waitFor(() => expect(screen.getByTestId('drill-camera').querySelector('video.is-mirrored')).toBeTruthy())
  })

  it('full screen: the camera fills the screen with Pause and Stop on it, and Exit or Escape leaves', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    const cam = await screen.findByTestId('drill-camera')
    expect(cam.className).not.toContain('is-full')

    await user.click(screen.getByTestId('camera-full'))
    expect(cam.className).toContain('is-full')
    expect(screen.getByRole('dialog', { name: 'Camera, full screen' })).toBe(cam)
    expect(screen.queryByTestId('camera-full')).toBeNull()
    const run = screen.getByTestId('camera-full-run')
    expect(run.textContent).toContain('Pause')
    await user.click(run)
    expect(FakeRecorder.made[0].state).toBe('paused')
    expect(run.textContent).toContain('Resume')

    await user.click(screen.getByTestId('camera-full-exit'))
    expect(cam.className).not.toContain('is-full')
    await user.click(screen.getByTestId('camera-full'))
    await user.keyboard('{Escape}')
    expect(cam.className).not.toContain('is-full')

    // Stop in full screen leaves it too.
    await user.click(screen.getByTestId('camera-full'))
    await user.click(screen.getByTestId('camera-stop'))
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(document.body.classList.contains('cam-full-open')).toBe(false)
  })

  it('finishing while recording keeps the take, turns the camera off, and lists it to save', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    await screen.findByTestId('camera-rec')
    await user.click(screen.getByTestId('player-next'))
    const takes = await screen.findByTestId('done-takes')
    expect(takes.textContent).toContain('Your videos')
    expect(takes.textContent).toContain('Sugar push')
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
  })

  it('a blocked camera says how to allow it', async () => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    expect((await screen.findByRole('alert')).textContent).toContain('camera is blocked')
  })

  it('a browser that can’t record still has the delayed replay', async () => {
    vi.stubGlobal('MediaRecorder', undefined)
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('camera-settings')
    expect(screen.getByTestId('mode-delay').getAttribute('aria-pressed')).toBe('true')
    expect((screen.getByTestId('mode-record') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('screen-start') as HTMLButtonElement).disabled).toBe(false)
    await act(async () => {})
  })
})

describe('Record and Delay are separate switches', () => {
  it('both on: records a take and shows the replay; the take ends with the drill, the replay carries on', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mix=' + encodeURIComponent('i.it_rio_sugar.60,i.it_rio_anchor.60'))
    await user.click(await screen.findByTestId('mode-delay'))
    expect(screen.getByTestId('mode-record').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('screen-start').textContent).toContain('Record + replay')
    await user.click(screen.getByTestId('screen-start'))
    expect((await screen.findByTestId('camera-rec')).textContent).toMatch(/REC · 0:\d\d · Replay in \d+s/)
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true }))
    expect(FakeRecorder.made).toHaveLength(1)
    expect(screen.getByTestId('replay-canvas')).toBeTruthy()
    await user.click(screen.getByTestId('player-next'))
    await waitFor(() => expect(FakeRecorder.made[0].state).toBe('inactive'))
    expect(screen.getByTestId('replay-canvas')).toBeTruthy()
    expect(screen.getByTestId('camera-rec').textContent).not.toMatch(/REC/)
    localStorage.clear()
  })

  it('both off: Start just shows the camera, live', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('mode-record'))
    expect(screen.getByTestId('screen-start').textContent).toContain('Start camera')
    await user.click(screen.getByTestId('screen-start'))
    expect((await screen.findByTestId('camera-rec')).textContent).toBe('LIVE')
    expect(FakeRecorder.made).toHaveLength(0)
    localStorage.clear()
  })
})

describe('delayed replay: see yourself N seconds behind, nothing recorded', () => {
  it('Delay is set from 10 s to 3 min in 10 s steps, remembered, and Start replays without recording or sound', async () => {
    const user = userEvent.setup()
    const { unmount } = renderApp('/train/play?item=it_rio_sugar')
    // Delay on, Record off: just the replay.
    await user.click(await screen.findByTestId('mode-delay'))
    await user.click(screen.getByTestId('mode-record'))
    expect(screen.getByTestId('mode-record').getAttribute('aria-pressed')).toBe('false')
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
    unmount()

    renderApp('/train/play?item=it_rio_sugar')
    expect((await screen.findByTestId('delay-value')).textContent).toBe('2:50')
    expect(screen.getByTestId('screen-start').textContent).toContain('2:50 behind')
    await user.click(screen.getByTestId('screen-start'))
    const run = await screen.findByTestId('screen-run')
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }))
    expect(FakeRecorder.made).toHaveLength(0)
    expect((await screen.findByTestId('camera-rec')).textContent).toMatch(/Replay in \d+s/)
    expect(screen.getByTestId('replay-canvas')).toBeTruthy()
    // Settings hide while it runs; Pause freezes the picture.
    expect(screen.queryByTestId('camera-settings')).toBeNull()
    await user.click(run)
    expect(run.textContent).toContain('Resume')
    await user.click(screen.getByTestId('camera-stop'))
    expect(screen.getByTestId('camera-settings')).toBeTruthy()
    localStorage.clear()
  })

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
