// The player's screen: Start turns your camera on. Rec (off to begin with)
// records a take, with sound; Delay shows you a while ago. A take ends with
// Rec off, Stop, its drill or a flip, and is saved to the phone.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fileName } from '../src/features/training/camera.ts'
import { renderApp } from './render.tsx'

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
let mic: { stop: ReturnType<typeof vi.fn> }
let applyConstraints: ReturnType<typeof vi.fn>
let getUserMedia: ReturnType<typeof vi.fn>
let downloads: string[]

beforeEach(() => {
  localStorage.clear() // the switches are remembered: each test starts from the defaults
  FakeRecorder.made = []
  tracks = [{ stop: vi.fn() }]
  mic = { stop: vi.fn() }
  applyConstraints = vi.fn(async () => {})
  const video = { ...tracks[0], getCapabilities: () => ({ zoom: { min: 0.5, max: 5, step: 0.1 } }), applyConstraints }
  getUserMedia = vi.fn(async (c: MediaStreamConstraints) => c.video
    ? { getTracks: () => tracks, getVideoTracks: () => [video] }
    : { getTracks: () => [mic], getAudioTracks: () => [mic] })
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.stubGlobal('MediaStream', class { parts: unknown[]; constructor(parts: unknown[]) { this.parts = parts } })
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  URL.createObjectURL = vi.fn(() => 'blob:take')
  downloads = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (this.download) downloads.push(this.download.toLowerCase().includes('sugar') ? 'sugar' : this.download)
  })
  URL.revokeObjectURL = vi.fn()
})
const videoCalls = () => getUserMedia.mock.calls.filter((c) => (c[0] as MediaStreamConstraints).video)
const micCalls = () => getUserMedia.mock.calls.filter((c) => !(c[0] as MediaStreamConstraints).video)

/** Start, then Rec: a take, recording. */
async function startRecording(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId('screen-start'))
  await user.click(await screen.findByTestId('mode-rec'))
  await waitFor(() => expect(FakeRecorder.made.at(-1)?.state).toBe('recording'))
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('recording your run', () => {
  it('asks for the camera only on Start; Rec records, with sound; Pause / Resume and Stop sit beside Complete; Stop keeps the take', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('screen-start')
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(getUserMedia).not.toHaveBeenCalled()
    // Not started: Start, and no Complete yet.
    const row = screen.getByTestId('screen-start').parentElement!
    expect([...row.children].map((b) => b.textContent)).toEqual(['Start', 'Skip'])

    await user.click(screen.getByTestId('screen-start'))
    expect(await screen.findByTestId('drill-camera')).toBeTruthy()
    // The camera alone: no microphone (it would put the phone in call mode), and no take until Rec.
    expect(getUserMedia).toHaveBeenCalledTimes(1)
    expect(getUserMedia.mock.calls[0][0]).toEqual({ video: { facingMode: 'user' }, audio: false })
    expect(applyConstraints).toHaveBeenCalledWith({ advanced: [{ zoom: 0.5 }] })
    expect(FakeRecorder.made).toHaveLength(0)
    const rec = screen.getByTestId('mode-rec')
    expect(rec.getAttribute('aria-pressed')).toBe('false')
    expect(screen.queryByTestId('camera-rec-dot')).toBeNull()

    // Rec: the microphone as a camera app uses it (no call processing), and a take.
    await user.click(rec)
    await waitFor(() => expect(FakeRecorder.made[0]?.state).toBe('recording'))
    expect(micCalls()[0][0]).toEqual({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
    expect(rec.getAttribute('aria-pressed')).toBe('true')
    expect(FakeRecorder.made[0].mimeType).toBe('video/webm')
    const run = screen.getByTestId('screen-run')
    expect(await screen.findByTestId('camera-rec-dot')).toBeTruthy()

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

    // Pause, Stop and Complete at the bottom, in a row; nothing of them on the camera.
    expect([...row.children].map((b) => b.textContent)).toEqual(['❚❚ Pause', '■ Stop', 'Skip', '✓ Complete'])
    expect(screen.getByTestId('drill-camera').contains(run)).toBe(false)
    // One drill: no drill before it, so no back arrow.
    expect(screen.queryByRole('button', { name: 'Previous drill' })).toBeNull()

    // Rec off ends a take; the camera stays on. Rec again for the next.
    await user.click(rec)
    expect(FakeRecorder.made[0].state).toBe('inactive')
    expect(mic.stop).toHaveBeenCalled()
    await waitFor(() => expect(downloads).toEqual(['sugar']))
    expect(screen.getByTestId('drill-camera')).toBeTruthy()
    await user.click(rec)
    await waitFor(() => expect(FakeRecorder.made[1]?.state).toBe('recording'))

    // Flipping the camera ends a take too: it's listed, saved to the phone as it ended (a download here).
    await user.click(screen.getByRole('button', { name: 'Use the back camera' }))
    await user.click(await screen.findByTestId('tab-takes'))
    const list = await screen.findByTestId('take-list')
    expect(within(list).getByText('Take 2')).toBeTruthy()
    await waitFor(() => expect(downloads).toEqual(['sugar', 'sugar']))
    expect(within(list).getAllByTestId('take-saved')[0].textContent).toContain('Saved to your phone')
    expect(within(list).getAllByRole('button', { name: 'Save' })).toHaveLength(2)
    await user.click(within(list).getAllByRole('button', { name: 'Watch' })[0])
    expect(screen.getByTestId('camera-take')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Back to camera' }))
    expect(screen.queryByTestId('camera-take')).toBeNull()
    // Named for the drill and when the take started.
    expect(fileName({ title: 'Quick practice', at: new Date(2026, 11, 31, 14, 32, 5).getTime(), blob: new Blob([], { type: 'video/mp4' }) })).toBe('quick-practice-2026-12-31-14-32-05.mp4')

    // Stop: the take (Rec stays on after the flip) is saved, the camera's off, and Start is back beside Complete.
    await waitFor(() => expect(FakeRecorder.made[2]?.state).toBe('recording'))
    await user.click(screen.getByTestId('camera-stop'))
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
    await waitFor(() => expect(downloads).toEqual(['sugar', 'sugar', 'sugar']))
    expect([...row.children].map((b) => b.textContent)).toEqual(['Start', 'Skip', '✓ Complete'])
  })

  it('flips between the front and back camera while recording, and remembers it', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await startRecording(user)
    const cam = await screen.findByTestId('drill-camera')
    expect(videoCalls()[0][0].video).toEqual({ facingMode: 'user' })
    expect(cam.querySelector('video.is-mirrored')).toBeTruthy()
    // The other camera straight away; the take so far is saved, and a new one starts.
    await user.click(screen.getByRole('button', { name: 'Use the back camera' }))
    await waitFor(() => expect(videoCalls()).toHaveLength(2))
    expect(videoCalls()[1][0].video).toEqual({ facingMode: 'environment' })
    expect(localStorage.getItem('8bit.cameraFacing')).toBe('environment')
    expect(FakeRecorder.made[0].state).toBe('inactive')
    await waitFor(() => expect(FakeRecorder.made[1]?.state).toBe('recording'))
    // The back camera isn't mirrored.
    await waitFor(() => expect(screen.getByTestId('drill-camera').querySelector('video.is-mirrored')).toBeNull())
  })

  it('full screen: the camera fills the screen with Pause and Stop in its bar, and Exit or Escape leaves', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await startRecording(user)
    const cam = await screen.findByTestId('drill-camera')
    expect(cam.className).not.toContain('is-full')

    await user.click(screen.getByTestId('camera-full'))
    expect(cam.className).toContain('is-full')
    expect(screen.getByRole('dialog', { name: 'Camera, full screen' })).toBe(cam)
    expect(screen.queryByTestId('camera-full')).toBeNull()
    const run = within(cam).getByTestId('camera-full-run')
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
    await user.click(within(cam).getByTestId('camera-full-stop'))
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(document.body.classList.contains('cam-full-open')).toBe(false)
  })

  it('finishing while recording saves the take to the phone and turns the camera off; saved, the done screen doesn’t list it', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await startRecording(user)
    await user.click(screen.getByTestId('player-next'))
    await screen.findByTestId('rate-drills')
    expect(downloads).toEqual(['sugar'])
    expect(screen.queryByTestId('done-takes')).toBeNull()
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
    expect(mic.stop).toHaveBeenCalled()
  })

  it('a take whose save was cancelled is listed on the done screen, to save', async () => {
    // An iPhone: the share sheet, and they close it.
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')
    Object.assign(navigator, { canShare: () => true, share: () => Promise.reject(Object.assign(new Error('no'), { name: 'AbortError' })) })
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await startRecording(user)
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

describe('Rec and Delay', () => {
  it('Start just turns the camera on: Rec is off, and Delay steps 0s, 30s, 1m, 2m, 5m and round again', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    const start = await screen.findByTestId('screen-start')
    expect(start.textContent).toBe('Start')
    // Before the camera's on: no switches.
    expect(screen.queryByTestId('mode-rec')).toBeNull()
    expect(screen.queryByTestId('mode-delay')).toBeNull()
    await user.click(start)
    const cam = await screen.findByTestId('drill-camera')
    expect(screen.getByTestId('mode-rec').getAttribute('aria-pressed')).toBe('false')
    expect(cam.className).not.toContain('is-recording')
    expect(screen.getByTestId('camera-rec').textContent).toBe('')

    const delay = screen.getByTestId('mode-delay')
    expect(delay.textContent).toBe('Delay 0s')
    expect(screen.queryByTestId('replay-canvas')).toBeNull()
    await user.click(delay)
    expect(delay.textContent).toBe('Delay 30s')
    expect(localStorage.getItem('8bit.replayDelay')).toBe('30')
    // The replay fills first: you, live and dimmed, with a countdown.
    expect(screen.getByTestId('replay-canvas').getAttribute('aria-label')).toBe('You, 30s ago')
    await waitFor(() => expect(screen.getByTestId('camera-rec').textContent).toMatch(/^Replay in \d+s$/))
    expect(cam.querySelector('video.is-dim')).toBeTruthy()
    const labels = []
    for (let k = 0; k < 4; k++) {
      await user.click(delay)
      labels.push(delay.textContent)
    }
    expect(labels).toEqual(['Delay 1m', 'Delay 2m', 'Delay 5m', 'Delay 0s'])
    expect(screen.queryByTestId('replay-canvas')).toBeNull()

    // Recording and a delay, both at once.
    await user.click(delay)
    await user.click(screen.getByTestId('mode-rec'))
    await waitFor(() => expect(screen.getByTestId('camera-rec').textContent).toMatch(/^0:\d\d · Replay in \d+s$/))
    expect(cam.className).toContain('is-recording')
  })

  it('the delay is remembered; Rec is off again next time', async () => {
    localStorage.setItem('8bit.replayDelay', '120')
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    expect((await screen.findByTestId('mode-delay')).textContent).toBe('Delay 2m')
    expect(screen.getByTestId('mode-rec').getAttribute('aria-pressed')).toBe('false')
  })

  it('the camera goes off with the drill: the take is saved, and the next drill starts with Start, Complete hidden again', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?mix=' + encodeURIComponent('i.it_rio_sugar.60,i.it_rio_anchor.60'))
    await startRecording(user)
    await user.click(screen.getByTestId('player-next'))
    await waitFor(() => expect(FakeRecorder.made[0].state).toBe('inactive'))
    expect(screen.queryByTestId('drill-camera')).toBeNull()
    expect(await screen.findByTestId('screen-start')).toBeTruthy()
    expect(screen.queryByTestId('player-next')).toBeNull()
    await waitFor(() => expect(downloads).toEqual(['sugar']))
  })

  it('Exit partway: the take isn’t saved', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await startRecording(user)
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByTestId('confirm-ok'))
    await waitFor(() => expect(FakeRecorder.made[0].state).toBe('inactive'))
    expect(downloads).toEqual([])
  })

  it('a browser that can’t record: the camera and Delay, no Rec', async () => {
    vi.stubGlobal('MediaRecorder', undefined)
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('screen-start'))
    expect(await screen.findByTestId('mode-delay')).toBeTruthy()
    expect(screen.queryByTestId('mode-rec')).toBeNull()
    await act(async () => {})
  })

  it('no camera at all: Start still starts the drill, and Complete shows', async () => {
    Reflect.deleteProperty(navigator, 'mediaDevices')
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    expect(await screen.findByText(/can’t use the camera/)).toBeTruthy()
    expect(screen.queryByTestId('player-next')).toBeNull()
    await user.click(screen.getByTestId('screen-start'))
    expect(screen.getByTestId('player-next')).toBeTruthy()
    expect(screen.queryByTestId('drill-camera')).toBeNull()
  })
})

describe('the drill while you record', () => {
  it('a drill with a video shows it first; recording, its instructions, with the video a tap away', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_tutorial')
    await waitFor(() => expect(screen.getByTestId('tab-video').getAttribute('aria-selected')).toBe('true'))
    await startRecording(user)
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
    await startRecording(user)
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
