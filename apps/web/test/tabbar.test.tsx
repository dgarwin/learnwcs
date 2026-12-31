// The bottom tab bar: three tabs (no Home: Practice is home), the right one lit, and moving between them.
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'

const tabs = () => within(screen.getByTestId('tabbar')).getAllByRole('link')
const current = () => tabs().find((a) => a.getAttribute('aria-current') === 'page')?.textContent

describe('tab bar', () => {
  it('has Library, History, Practice (big, in the middle), Discover and Friends (Settings is in the W menu)', async () => {
    renderApp('/')
    await screen.findByTestId('tabbar')
    expect(tabs().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Library', '/library'],
      ['History', '/ranks'],
      ['Practice', '/train'],
      ['Discover', '/discover'],
      ['Friends', '/friends'],
    ])
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    expect(tabs().filter((a) => a.className.includes('tab-main')).map((a) => a.textContent)).toEqual(['Practice'])
  })

  it('opens on Practice, moves between the areas and lights the current tab', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')
    await screen.findByTestId('screen-train')
    expect(router.state.location.pathname).toBe('/train')
    expect(current()).toBe('Practice')

    for (const [label, path, testid] of [
      ['Friends', '/friends', 'screen-map'],
      ['Discover', '/discover', 'screen-discover'],
      ['Practice', '/train', 'screen-train'],
    ] as const) {
      await user.click(within(screen.getByTestId('tabbar')).getByRole('link', { name: label }))
      expect(await screen.findByTestId(testid)).toBeTruthy()
      expect(router.state.location.pathname).toBe(path)
      expect(current()).toBe(label)
    }
  })

  it('lights the area’s tab on its inner screens', async () => {
    for (const [path, tab] of [['/find', 'Friends'], ['/s/u_maya', 'Friends'], ['/library', 'Library'], ['/ranks', 'History'], ['/ranks/me', 'History'], ['/leaderboards', 'History']] as const) {
      const view = renderApp(path)
      await screen.findByTestId('tabbar')
      expect(current()).toBe(tab)
      view.unmount()
    }
  })

  it('the old /map links land on Friends, keeping the query', async () => {
    const { router } = renderApp('/map?focus=u_maya')
    await screen.findByTestId('screen-map')
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/friends?focus=u_maya')
    expect(current()).toBe('Friends')
  })

  it('back navigation returns to the previous tab', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/train')
    await screen.findByTestId('tabbar')
    await user.click(within(screen.getByTestId('tabbar')).getByRole('link', { name: 'Friends' }))
    await screen.findByTestId('screen-map')
    await act(() => router.navigate(-1))
    expect(await screen.findByTestId('screen-train')).toBeTruthy()
  })
})
