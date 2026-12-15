// The "app opened" signal: once on open, then at most once an hour.
import { describe, expect, it, vi } from 'vitest'
import { OPENED_EVERY_MS, startOpened } from '../src/app/opened.ts'

function setup() {
  let now = 1_000_000_000
  const store = new Map<string, string>()
  const write = vi.fn(async (_uid: string) => {})
  let userCb: (u: string | null) => void = () => {}
  let visibleCb: () => void = () => {}
  const send = startOpened({
    onUser: (cb) => { userCb = cb },
    write,
    now: () => now,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    onVisible: (cb) => { visibleCb = cb },
  })
  return { send, write, signIn: (u: string | null) => userCb(u), visible: () => visibleCb(), tick: (ms: number) => { now += ms } }
}

describe('opened signal', () => {
  it('writes when someone is signed in, then at most once an hour', async () => {
    const s = setup()
    expect(await s.send()).toBe(false)
    s.signIn('u1')
    await vi.waitFor(() => expect(s.write).toHaveBeenCalledTimes(1))
    expect(s.write).toHaveBeenCalledWith('u1')
    s.tick(OPENED_EVERY_MS - 1)
    s.visible()
    expect(await s.send()).toBe(false)
    s.tick(1)
    expect(await s.send()).toBe(true)
    expect(s.write).toHaveBeenCalledTimes(2)
  })
  it('a failed write is retried at the next chance', async () => {
    const s = setup()
    s.write.mockRejectedValueOnce(new Error('offline'))
    s.signIn('u1')
    await vi.waitFor(() => expect(s.write).toHaveBeenCalledTimes(1))
    expect(await s.send()).toBe(true)
  })
})
