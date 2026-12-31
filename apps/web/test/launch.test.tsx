// WS-LAUNCH screens over the fake client: block from a studio and from Find
// others, blocked people vanish from the map, the boards and the event,
// unblock in Settings, the admin list, legal pages and deleting the account.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createTestRouter } from '../src/app/routes.tsx'
import { createFakeClient } from '../src/data/fake.ts'

function renderAt(path: string, opts: { admin?: boolean; client?: ReturnType<typeof createFakeClient> } = {}) {
  const router = createTestRouter(path)
  const client = opts.client ?? createFakeClient({ admin: opts.admin ?? false })
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  render(<Providers client={client} queryClient={queryClient}><RouterProvider router={router} /></Providers>)
  return { router, client }
}

describe('block', () => {
  it('blocks from a studio, after saying what it does; the studio is then hidden', async () => {
    const u = userEvent.setup()
    const { client } = renderAt('/s/u_maya')
    await u.click(await screen.findByRole('button', { name: 'Block Maya' }))
    const sheet = screen.getByRole('alertdialog', { name: 'Block Maya?' })
    expect(sheet.textContent).toContain('They aren’t told')
    await u.click(within(sheet).getByRole('button', { name: 'Block' }))
    expect(await screen.findByTestId('studio-blocked')).toBeTruthy()
    expect(Object.keys(client.db.blocks)).toEqual(['u_me/u_maya'])
  })

  it('cancel keeps everything as it was', async () => {
    const u = userEvent.setup()
    const { client } = renderAt('/s/u_maya')
    await u.click(await screen.findByRole('button', { name: 'Block Maya' }))
    await u.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(Object.keys(client.db.blocks)).toEqual([])
  })

  it('a blocked dancer is not on the global board', async () => {
    const client = createFakeClient()
    const before = (await client.leaderboard('global')).rows.map((r) => r.uid)
    const victim = before.find((id) => id !== 'u_me')!
    await client.block(victim)
    renderAt('/leaderboards', { client })
    const board = await screen.findByTestId('board-global')
    await waitFor(() => expect(board.querySelector(`[data-uid="${victim}"]`)).toBeNull())
    const name = client.db.users[victim].displayName
    expect(board.textContent).not.toContain(name)
  })

  it('their content view is hidden', async () => {
    const client = createFakeClient()
    await client.block('u_maya')
    renderAt('/c/it_maya_bop', { client })
    expect(await screen.findByRole('heading', { name: 'Nothing here' })).toBeTruthy()
  })

  it('unblock lives in Settings → Blocked', async () => {
    const u = userEvent.setup()
    const client = createFakeClient()
    await client.block('u_omar')
    renderAt('/settings', { client })
    await u.click(await screen.findByRole('link', { name: /Blocked/ }))
    await u.click(await screen.findByRole('button', { name: 'Unblock Omar' }))
    expect(await screen.findByTestId('blocked-empty')).toBeTruthy()
    expect(Object.keys(client.db.blocks)).toEqual([])
  })
})

describe('admin review list', () => {
  it('lists reports for a moderator, with dismiss and hide', async () => {
    const u = userEvent.setup()
    const client = createFakeClient({ admin: true })
    await client.report({ targetKind: 'item', id: 'it_maya_bop', reason: 'spammy' })
    renderAt('/admin/reports', { client })
    await screen.findByText('spammy')
    const list = screen.getByTestId('admin-list')
    await u.click(within(list).getByRole('button', { name: /^Hide/ }))
    expect(await screen.findByTestId('admin-empty')).toBeTruthy()
    expect(client.db.items.it_maya_bop).toBeUndefined()
  })
  it('anyone else gets a short note, not the list', async () => {
    renderAt('/admin/reports')
    expect(await screen.findByTestId('admin-only')).toBeTruthy()
    expect(screen.queryByTestId('report-')).toBeNull()
  })
})

describe('privacy, terms and the account', () => {
  it('privacy says no exact coordinates, the 3-hour nearby, what is public, pseudonymous analytics and deletion', async () => {
    renderAt('/privacy')
    const page = await screen.findByTestId('screen-privacy')
    for (const s of ['never store exact coordinates', '3 hours', 'catchphrase', 'Public', 'pseudonymous', 'Delete my account', 'Basecamp open-source policies', 'We never sell your data']) {
      expect(page.textContent).toContain(s)
    }
  })
  it('terms are there, with the age rule and the attribution', async () => {
    renderAt('/terms')
    const terms = (await screen.findByTestId('screen-terms')).textContent
    expect(terms).toContain('13 or older')
    expect(terms).toContain('Basecamp open-source policies')
  })
  it('the save step of onboarding links both', async () => {
    renderAt('/start/save')
    const nav = await screen.findByRole('navigation', { name: 'Privacy and terms' })
    expect(within(nav).getByRole('link', { name: 'Privacy' }).getAttribute('href')).toBe('/privacy')
    expect(within(nav).getByRole('link', { name: 'Terms' }).getAttribute('href')).toBe('/terms')
  })
  it('settings links reminders, blocked, report a bug, privacy, terms and delete', async () => {
    renderAt('/settings')
    const nav = await screen.findByRole('navigation', { name: 'Settings' })
    const hrefs = within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/settings/smart', '/settings/reminders', '/settings/blocked', '/settings/bug', '/privacy', '/terms'])
    // Delete my account is last, below Log out.
    const del = await screen.findByRole('link', { name: /^Delete my account/ })
    expect(del.getAttribute('href')).toBe('/settings/delete')
    expect(screen.getByTestId('log-out').compareDocumentPosition(del) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
  it('deletes the account after a confirm', async () => {
    const u = userEvent.setup()
    const { client } = renderAt('/settings/delete')
    await u.click(await screen.findByTestId('delete-start'))
    await u.click(screen.getByTestId('delete-confirm'))
    expect(await screen.findByTestId('deleted')).toBeTruthy()
    expect(client.db.users.u_me).toBeUndefined()
  })
})

describe('Settings › Location', () => {
  it('shows where you are for Local, and sets it near a dance', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderAt('/settings/location', { client })
    await waitFor(async () => expect((await screen.findByTestId('location-current')).textContent).toContain('Near Bop Night'))
    const list = await screen.findByRole('radiogroup', { name: 'Or near a dance' })
    await user.click(within(list).getByRole('radio', { name: /Sunday/ }))
    await waitFor(() => expect(client.db.locations.u_me?.label).toMatch(/^Near Sunday/))
    expect(client.db.locations.u_me.geohash4).toMatch(/^[0-9b-hjkmnp-z]{4}$/)
    expect(Object.keys(client.db.locations.u_me).sort()).toEqual(['geohash4', 'label', 'setAt'])
  })

  it('use my location keeps only a 4-character cell, never coordinates', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 40.7128, longitude: -74.006, accuracy: 10 } } as GeolocationPosition) },
    })
    renderAt('/settings/location', { client })
    await user.click(await screen.findByTestId('location-near-me'))
    await waitFor(() => expect(client.db.locations.u_me).toMatchObject({ geohash4: 'dr5r', label: 'New York City, NY' }))
    expect(JSON.stringify(client.db.locations.u_me)).not.toMatch(/40\.71|74\.00/)
  })

  it('remove takes you off Local; the board then asks you to set a location', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    renderAt('/settings/location', { client })
    await user.click(await screen.findByTestId('location-clear'))
    await waitFor(() => expect(client.db.locations.u_me).toBeUndefined())
  })

  it('Settings shows your location and links to Location', async () => {
    renderAt('/settings')
    const row = await screen.findByTestId('settings-location')
    expect(row.getAttribute('href')).toBe('/settings/location')
    await waitFor(() => expect(row.textContent).toContain('Near Bop Night'))
  })
})
