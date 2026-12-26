import { describe, expect, it, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createTestRouter } from '../src/app/routes.tsx'
import { createFakeClient } from '../src/data/fake.ts'
import { afterSave } from '../src/features/onboarding/finish.ts'
import { AFTER_LOGIN, takeAfterLogin } from '../src/features/shared/afterLogin.ts'
import { collectionShare, drillShare, saveSharedCopy, sharedDrill, shareThing } from '../src/features/shared/links.ts'

function renderAt(path: string, client: ReturnType<typeof createFakeClient>) {
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  const router = createTestRouter(path)
  render(<Providers client={client} queryClient={queryClient}><RouterProvider router={router} /></Providers>)
  return router
}

beforeEach(() => localStorage.clear())

describe('what a share link carries', () => {
  it('a drill: its name, notes and video; an odd link is left off', () => {
    expect(sharedDrill({ title: 'Anchor', text: 'Small.', url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' }))
      .toEqual({ title: 'Anchor', text: 'Small.', url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' })
    expect(sharedDrill({ title: 'Anchor', url: 'https://evil.example/x' })).toEqual({ title: 'Anchor' })
  })
  it('a collection: its drills in order, at their lengths; missing ones left out', () => {
    const c = createFakeClient()
    const ci = { ...c.db.circuits.ci_maya_anchors, id: 'ci_maya_anchors' }
    const items = new Map([['it_maya_bop', c.db.items.it_maya_bop]])
    const { id, input } = collectionShare(ci, items, 'u_me')
    expect(id).toBe('c-u_me-ci_maya_anchors')
    expect(input.kind).toBe('collection')
    expect(input.drills).toEqual([{ title: 'Small anchors from Bop Night', text: 'Keep the anchor small. Breathe on 5.', seconds: 60 }])
  })
  it('sharing your own thing again keeps its link; someone else’s gets one of your own', async () => {
    const c = createFakeClient()
    const mine = drillShare({ ...c.db.items.it_me_frame, id: 'it_me_frame' }, 'u_me')
    // Yours alone (your account and the drill), so it's known before it's saved.
    expect(mine.id).toBe('d-u_me-it_me_frame')
    expect(await c.share(mine.input, mine.id)).toBe(mine.id)
    expect(await c.share(mine.input, mine.id)).toBe(mine.id)
    expect((await c.shared(mine.id))?.by.name).toBe('Dani')
    // With your own move, so the link shows you dancing it.
    c.db.users.u_me.move = 'twerk'
    await c.share(mine.input, mine.id)
    expect((await c.shared(mine.id))?.by.move).toBe('twerk')
    c.db.shares['d-it_x'] = { ...c.db.shares.sh_maya_warmup }
    expect(await c.share(mine.input, 'd-it_x')).not.toBe('d-it_x')
  })
  it('the share sheet opens straight away, without waiting for the link to save', async () => {
    const c = createFakeClient()
    let release!: () => void
    const slow = new Promise<void>((r) => { release = r })
    const real = c.share.bind(c)
    c.share = async (input, id) => { await slow; return real(input, id) }
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    const done = shareThing(c, drillShare({ ...c.db.items.it_me_frame, id: 'it_me_frame' }, 'u_me'))
    await new Promise((r) => setTimeout(r, 0))
    // The sheet is open with the link while the save is still on its way.
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: expect.stringMatching(/\/shared\/d-u_me-it_me_frame$/) }))
    release()
    expect(await done).toBe('Shared.')
    expect(c.db.shares['d-u_me-it_me_frame']).toBeTruthy()
    Reflect.deleteProperty(navigator, 'share')
  })

  it('a link that didn’t save says so', async () => {
    const c = createFakeClient()
    c.share = async () => { throw new Error('down') }
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} })
    expect(await shareThing(c, drillShare({ ...c.db.items.it_me_frame, id: 'it_me_frame' }, 'u_me'))).toMatch(/didn’t save/)
    Reflect.deleteProperty(navigator, 'share')
  })

  it('saving a copy makes your own drills and collection', async () => {
    const c = createFakeClient()
    const href = await saveSharedCopy(c, c.db.shares.sh_maya_warmup)
    const id = decodeURIComponent(href.split('/').pop()!)
    const copy = c.db.circuits[id]
    expect(copy.owner).toEqual({ kind: 'user', id: c.uid })
    expect(copy.name).toBe('Maya’s warm-up')
    expect(copy.steps.map((s) => [c.db.items[s.itemId].title, s.seconds])).toEqual([['Stretch and anchor', 120], ['Small anchors from Bop Night', 60]])
    expect((await c.library()).some((l) => l.kind === 'circuit' && l.id === id)).toBe(true)
  })
})

describe('/shared/:id', () => {
  it('signed out: shows the collection and asks you to make an account', async () => {
    const c = createFakeClient({ newUser: true })
    c.db.shares.sh_maya_warmup.by.move = 'floss'
    renderAt('/shared/sh_maya_warmup', c)
    expect((await screen.findByTestId('shared-title')).textContent).toContain('Maya’s warm-up')
    expect(screen.getByTestId('shared-by').textContent).toContain('Maya shared this collection with you.')
    // Maya's own dancer, doing her move.
    expect(screen.getByTestId('shared-by').querySelector('[data-move]')?.getAttribute('data-move')).toBe('floss')
    expect(within(screen.getByTestId('shared-drills')).getAllByRole('listitem')).toHaveLength(2)
    const join = await screen.findByTestId('shared-join')
    expect(join.textContent).toContain('Make a free account')
    expect(within(join).getByRole('link', { name: 'Make my account' }).getAttribute('href')).toBe('/start?shared=sh_maya_warmup&from=maya&via=link')
    expect(screen.queryByTestId('shared-save')).toBeNull()
  })
  it('I already have an account: logging in comes back here and saves', async () => {
    const c = createFakeClient({ newUser: true })
    const router = renderAt('/shared/sh_maya_warmup', c)
    await userEvent.click(await screen.findByTestId('shared-login'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(takeAfterLogin()).toBe('/shared/sh_maya_warmup?save=1')
    expect(takeAfterLogin()).toBeNull()
    localStorage.setItem(AFTER_LOGIN, 'https://evil.example')
    expect(takeAfterLogin()).toBeNull()
  })
  it('making an account comes back here and saves', () => {
    expect(afterSave({ shared: 'sh_maya_warmup', from: 'maya' })).toBe('/shared/sh_maya_warmup?save=1')
    expect(afterSave({ shared: '../x' })).toBe('/start/visit')
  })
  it('signed in: save a copy to your library', async () => {
    const c = createFakeClient()
    renderAt('/shared/sh_maya_warmup', c)
    await userEvent.click(await screen.findByTestId('shared-save'))
    const saved = await screen.findByTestId('shared-saved')
    const href = within(saved).getByRole('link', { name: 'Open my copy' }).getAttribute('href')!
    expect(c.db.circuits[decodeURIComponent(href.split('/').pop()!)].name).toBe('Maya’s warm-up')
  })
  it('back from signing up (?save=1): saves without a tap', async () => {
    const c = createFakeClient()
    const before = Object.keys(c.db.circuits).length
    renderAt('/shared/sh_maya_warmup?save=1', c)
    await screen.findByTestId('shared-saved')
    expect(Object.keys(c.db.circuits).length).toBe(before + 1)
  })
  it('a link that is gone says so', async () => {
    renderAt('/shared/nope', createFakeClient({ newUser: true }))
    expect(await screen.findByText(/doesn’t work any more/)).toBeTruthy()
  })
  it('Practice now: anyone can run it, signed out too', async () => {
    renderAt('/shared/sh_maya_warmup', createFakeClient({ newUser: true }))
    expect((await screen.findByTestId('shared-practice')).getAttribute('href')).toBe('/train/play?shared=sh_maya_warmup')
  })
})

describe('running a shared link', () => {
  it('signed out: plays its drills in order, nothing is saved, and asks you to make an account', async () => {
    const c = createFakeClient({ newUser: true })
    const user = userEvent.setup()
    renderAt('/train/play?shared=sh_maya_warmup', c)
    expect((await screen.findByTestId('current-drill')).textContent).toContain('Stretch and anchor')
    expect(screen.queryByTestId('drill-timer')).toBeNull()
    expect(screen.getByTestId('player-where').textContent).toContain('Maya’s warm-up')
    await user.click(screen.getByTestId('player-next'))
    expect((await screen.findByTestId('current-drill')).textContent).toContain('Small anchors from Bop Night')
    const before = JSON.stringify(c.db)
    await user.click(screen.getByTestId('player-next'))
    const join = await screen.findByTestId('guest-join')
    expect(within(join).getByTestId('guest-signup').getAttribute('href')).toBe('/start?shared=sh_maya_warmup&from=maya&via=link')
    expect(JSON.stringify(c.db)).toBe(before)
  })
  it('signed in: the time counts; its drills aren’t rated; offers to save it', async () => {
    const c = createFakeClient()
    const user = userEvent.setup()
    renderAt('/train/play?shared=sh_maya_warmup', c)
    await screen.findByTestId('current-drill')
    await user.click(screen.getByTestId('player-next'))
    await screen.findByText('Small anchors from Bop Night')
    await user.click(screen.getByTestId('player-next'))
    const keep = await screen.findByTestId('done-keep-shared')
    expect(within(keep).getByRole('link').getAttribute('href')).toBe('/shared/sh_maya_warmup')
    await waitFor(async () => {
      const s = (await c.mySessions()).find((x) => x.kind === 'circuit' && x.items.length === 0)
      expect(s).toBeTruthy()
    })
    expect(screen.queryByTestId('rate-drills')).toBeNull()
  })
})

