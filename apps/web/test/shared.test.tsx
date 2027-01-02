import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createTestRouter } from '../src/app/routes.tsx'
import { createFakeClient } from '../src/data/fake.ts'
import { afterSave } from '../src/features/onboarding/finish.ts'
import { AFTER_LOGIN, takeAfterLogin } from '../src/features/shared/afterLogin.ts'
import { collectionShare, drillShare, saveSharedCopy, sharedDrill } from '../src/features/shared/links.ts'

function renderAt(path: string, client: ReturnType<typeof createFakeClient>) {
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  const router = createTestRouter(path)
  render(<Providers client={client} queryClient={queryClient}><RouterProvider router={router} /></Providers>)
  return router
}

beforeEach(() => localStorage.clear())

describe('what a share link carries', () => {
  it('a drill: its name, goal, notes and its video or link, from any site; only a real web link', () => {
    expect(sharedDrill({ title: 'Anchor', objective: 'Stay back.', text: 'Small.', url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' }))
      .toEqual({ title: 'Anchor', objective: 'Stay back.', text: 'Small.', url: 'https://www.youtube.com/watch?v=abcdefghijk', provider: 'youtube' })
    // A Google Drive video (or any site's link) goes too.
    expect(sharedDrill({ title: 'Frame', url: 'https://drive.google.com/file/d/1AbCdEfGh/view' })).toEqual({ title: 'Frame', url: 'https://drive.google.com/file/d/1AbCdEfGh/view' })
    expect(sharedDrill({ title: 'Anchor', url: 'javascript:alert(1)' })).toEqual({ title: 'Anchor' })
  })
  it('a collection: its drills in order, at their lengths; missing ones left out', () => {
    const c = createFakeClient()
    const ci = { ...c.db.circuits.ci_maya_anchors, id: 'ci_maya_anchors' }
    const items = new Map([['it_maya_bop', c.db.items.it_maya_bop]])
    const { id, input } = collectionShare(ci, items, 'u_me')
    expect(id).toBe('c-u_me-ci_maya_anchors')
    expect(input.kind).toBe('collection')
    const bop = c.db.items.it_maya_bop
    expect(input.drills).toEqual([{ title: 'Small anchors from Bop Night', text: bop.text, url: bop.url, provider: bop.provider, seconds: 60 }])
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
  it('the share page makes your own collection public, saves the link and shows its picture', async () => {
    const c = createFakeClient()
    const id = 'ci_me_new'
    c.db.circuits[id] = { owner: { kind: 'user', id: 'u_me' }, name: 'Boogie L1 Week 1', steps: [{ itemId: 'it_me_frame', seconds: 60 }], published: false, visibility: 'private', totalSec: 60, createdAt: c.db.items.it_me_frame.createdAt }
    renderAt(`/share/collection/${id}`, c)
    expect((await screen.findByTestId('share-public-note')).textContent).toMatch(/Sharing makes this collection public.*To make it private again, go back to the collection/)
    const pic = await screen.findByRole('img', { name: /Boogie L1 Week 1/ })
    expect(pic.getAttribute('src')).toBe('/img/shared/c-u_me-ci_me_new.png?size=story')
    expect(c.db.circuits[id].visibility).toBe('public')
    // Its own drills too, so the link opens them.
    expect(c.db.items.it_me_frame.visibility).toBe('public')
    expect((await c.shared('c-u_me-ci_me_new'))?.drills.map((d) => d.title)).toEqual(['Keep my frame'])
    expect(screen.getByRole('link', { name: 'the collection' }).getAttribute('href')).toBe(`/circuits/${id}`)
    expect(screen.getByRole('button', { name: /Save image/ })).toBeTruthy()
  })

  it('sharing someone else’s drill shares a link of your own, and says nothing about public', async () => {
    const c = createFakeClient()
    renderAt('/share/drill/it_maya_bop', c)
    expect((await screen.findByRole('img', { name: /Small anchors/ })).getAttribute('src')).toBe('/img/shared/d-u_me-it_maya_bop.png?size=story')
    expect(screen.queryByTestId('share-public-note')).toBeNull()
    expect(c.db.shares['d-u_me-it_maya_bop']).toBeTruthy()
  })

  it('a link that didn’t save says so, and tries again', async () => {
    const c = createFakeClient()
    const real = c.share.bind(c)
    let fail = true
    c.share = async (input, id) => { if (fail) throw new Error('down'); return real(input, id) }
    renderAt('/share/drill/it_me_frame', c)
    expect((await screen.findByRole('alert')).textContent).toMatch(/didn’t save/)
    fail = false
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(c.db.shares['d-u_me-it_me_frame']).toBeTruthy()
  })

  it('making it private again takes the link down', async () => {
    const c = createFakeClient()
    const user = userEvent.setup()
    renderAt('/share/drill/it_me_frame', c)
    await screen.findByRole('img', { name: /Keep my frame/ })
    expect(c.db.items.it_me_frame.visibility).toBe('public')
    renderAt('/c/it_me_frame', c)
    const sw = await screen.findByRole('switch', { name: 'Make public' })
    expect(sw.getAttribute('aria-checked')).toBe('true')
    await user.click(sw)
    await waitFor(() => expect(c.db.items.it_me_frame.visibility).toBe('private'))
    await waitFor(() => expect(c.db.shares['d-u_me-it_me_frame']).toBeUndefined())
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
    expect(join.textContent).toContain('Train WCS is the most comprehensive West Coast Swing learning platform and it’s FREE. Make an account today!')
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
    expect(afterSave({ shared: '../x' })).toBe('/train')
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
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    expect((await screen.findByTestId('current-drill')).textContent).toContain('Small anchors from Bop Night')
    const before = JSON.stringify(c.db)
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    const join = await screen.findByTestId('guest-join')
    expect(within(join).getByTestId('guest-signup').getAttribute('href')).toBe('/start?shared=sh_maya_warmup&from=maya&via=link')
    expect(JSON.stringify(c.db)).toBe(before)
  })
  it('signed in: the time counts; its drills aren’t rated; offers to save it', async () => {
    const c = createFakeClient()
    const user = userEvent.setup()
    renderAt('/train/play?shared=sh_maya_warmup', c)
    await screen.findByTestId('current-drill')
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    await screen.findByText('Small anchors from Bop Night')
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    const keep = await screen.findByTestId('done-keep-shared')
    expect(within(keep).getByRole('link').getAttribute('href')).toBe('/shared/sh_maya_warmup')
    await waitFor(async () => {
      const s = (await c.mySessions()).find((x) => x.kind === 'circuit' && x.items.length === 0)
      expect(s).toBeTruthy()
    })
    expect(screen.queryByTestId('rate-drills')).toBeNull()
  })
})

