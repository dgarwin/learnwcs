// Filming your run: the camera replaces the dancer in the player. It asks for
// the camera only when you tap Record, keeps a take when the drill moves on,
// and lists your takes, to save, when the session is done.
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
let getUserMedia: ReturnType<typeof vi.fn>

beforeEach(() => {
  FakeRecorder.made = []
  tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
  getUserMedia = vi.fn(async () => ({ getTracks: () => tracks }))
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
  it('asks for the camera only on Record; Stop keeps a take you can save', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('drill-camera')
    expect(getUserMedia).not.toHaveBeenCalled()

    await user.click(screen.getByTestId('camera-record'))
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: true, video: expect.objectContaining({ facingMode: 'user' }) }))
    expect(await screen.findByTestId('camera-rec')).toBeTruthy()
    expect(FakeRecorder.made[0].mimeType).toBe('video/webm')

    // Pause holds the take; Resume carries on.
    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(FakeRecorder.made[0].state).toBe('paused')
    await user.click(screen.getByRole('button', { name: 'Resume' }))
    expect(FakeRecorder.made[0].state).toBe('recording')

    await user.click(screen.getByTestId('camera-stop'))
    const list = await screen.findByTestId('take-list')
    expect(within(list).getByText('Take 1')).toBeTruthy()
    expect(within(list).getByRole('button', { name: 'Save' })).toBeTruthy()
    // The camera stays on for another take, then turns off.
    expect(screen.getByTestId('camera-record').textContent).toContain('Record another take')
    await user.click(screen.getByRole('button', { name: 'Camera off' }))
    expect(tracks.every((t) => t.stop.mock.calls.length > 0)).toBe(true)
  })

  it('finishing while recording keeps the take, turns the camera off, and lists it to save', async () => {
    const user = userEvent.setup()
    renderApp('/train/play?item=it_rio_sugar')
    await user.click(await screen.findByTestId('camera-record'))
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
    await user.click(await screen.findByTestId('camera-record'))
    expect((await screen.findByRole('alert')).textContent).toContain('camera is blocked')
  })

  it('a browser that can’t record says so', async () => {
    vi.stubGlobal('MediaRecorder', undefined)
    renderApp('/train/play?item=it_rio_sugar')
    await screen.findByTestId('drill-camera')
    await waitFor(() => expect(screen.getByText(/can’t record video/)).toBeTruthy())
    expect((screen.getByTestId('camera-record') as HTMLButtonElement).disabled).toBe(true)
    await act(async () => {})
  })
})
