import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { RouterProvider } from 'react-router'
import { Providers } from '../src/app/Providers.tsx'
import { makeQueryClient } from '../src/app/queryClient.ts'
import { createTestRouter } from '../src/app/routes.tsx'
import { createFakeClient } from '../src/data/fake.ts'
import { bugContext, recordError, recordScreen, resetBugContext, screenOf } from '../src/features/bugs/context.ts'

function renderAt(path: string, { client }: { client: ReturnType<typeof createFakeClient> }) {
  const queryClient = makeQueryClient()
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  render(<Providers client={client} queryClient={queryClient}><RouterProvider router={createTestRouter(path)} /></Providers>)
}

describe('what a bug report carries', () => {
  beforeEach(() => resetBugContext())
  it('paths lose ids and handles; repeats collapse; ten at most', () => {
    expect(screenOf('/u/maya')).toBe('/u/:id')
    expect(screenOf('/s/u_me')).toBe('/s/:id')
    expect(screenOf('/e/code/AB12')).toBe('/e/code/:id')
    expect(screenOf('/circuits/ci_1')).toBe('/circuits/:id')
    expect(screenOf('/leaderboards/local')).toBe('/leaderboards/local')
    recordScreen('/train')
    recordScreen('/train')
    recordScreen('/u/maya')
    expect(bugContext().screens).toEqual(['/train', '/u/:id'])
    for (let i = 0; i < 12; i++) recordScreen(`/x${i}`)
    expect(bugContext().screens).toHaveLength(10)
  })
  it('keeps the last five errors, with their names', () => {
    recordError(new TypeError('x is undefined'))
    recordError('plain')
    expect(bugContext().errors).toEqual(['TypeError: x is undefined', 'plain'])
    for (let i = 0; i < 7; i++) recordError(`e${i}`)
    expect(bugContext().errors).toEqual(['e2', 'e3', 'e4', 'e5', 'e6'])
  })
})

describe('Settings › Report a bug', () => {
  beforeEach(() => resetBugContext())
  it('shows what goes with it, sends it, and moderators see it', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    recordScreen('/train/play')
    recordError(new Error('boom'))
    renderAt('/settings/bug', { client })
    const form = await screen.findByTestId('bug-form')
    const send = within(form).getByTestId('bug-send') as HTMLButtonElement
    expect(send.disabled).toBe(true)
    const shown = within(form).getByTestId('bug-context')
    expect(shown.textContent).toContain('/train/play')
    expect(shown.textContent).toContain('Error: boom')
    await user.type(within(form).getByLabelText('What happened?'), 'Hard goes grey after I tap it')
    await user.click(send)
    await screen.findByTestId('bug-thanks')
    const [saved] = Object.values(client.db.bugReports)
    expect(saved).toMatchObject({ from: 'u_me', text: 'Hard goes grey after I tap it' })
    expect(saved.context.screens).toEqual(['/train/play'])
    expect(saved.context.errors).toEqual(['Error: boom'])
  })
  it('Settings has the row', async () => {
    renderAt('/settings', { client: createFakeClient() })
    const row = await screen.findByRole('link', { name: /Report a bug/ })
    expect(row.getAttribute('href')).toBe('/settings/bug')
  })
  it('the moderators list it and close it', async () => {
    const user = userEvent.setup()
    const client = createFakeClient({ admin: true })
    await client.reportBug({ text: 'Map is slow', context: bugContext() })
    renderAt('/admin/bugs', { client })
    const list = await screen.findByTestId('admin-bugs')
    await within(list).findByText('Map is slow')
    await user.click(within(list).getByRole('button', { name: /Close: Map is slow/ }))
    await screen.findByTestId('admin-empty')
    await waitFor(() => expect(Object.keys(client.db.bugReports)).toHaveLength(0))
  })
})
