// The bottom tab bar: four tabs, the right one lit, and moving between them.
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'

const tabs = () => within(screen.getByTestId('tabbar')).getAllByRole('link')
const current = () => tabs().find((a) => a.getAttribute('aria-current') === 'page')?.textContent

describe('tab bar', () => {
  it('has Home, Map, Train and Ranks, in order, pointing at their areas', async () => {
    renderApp('/')
    await screen.findByTestId('screen-home')
    expect(tabs().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Home', '/'],
      ['Map', '/map'],
      ['Train', '/train'],
      ['Ranks', '/ranks'],
    ])
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })

  it('moves between the four areas and lights the current tab', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')
    await screen.findByTestId('screen-home')
    expect(current()).toBe('Home')

    for (const [label, path, testid] of [
      ['Map', '/map', 'screen-map'],
      ['Train', '/train', 'screen-train'],
      ['Ranks', '/ranks', 'screen-ranks'],
      ['Home', '/', 'screen-home'],
    ] as const) {
      await user.click(within(screen.getByTestId('tabbar')).getByRole('link', { name: label }))
      expect(await screen.findByTestId(testid)).toBeTruthy()
      expect(router.state.location.pathname).toBe(path)
      expect(current()).toBe(label)
    }
  })

  it('lights the area’s tab on its inner screens', async () => {
    for (const [path, tab] of [['/find', 'Map'], ['/s/u_maya', 'Map'], ['/library', 'Train'], ['/ranks/me', 'Ranks']] as const) {
      const view = renderApp(path)
      await screen.findByTestId('tabbar')
      expect(current()).toBe(tab)
      view.unmount()
    }
  })

  it('back navigation returns to the previous tab', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/')
    await screen.findByTestId('screen-home')
    await user.click(within(screen.getByTestId('tabbar')).getByRole('link', { name: 'Map' }))
    await screen.findByTestId('screen-map')
    await user.click(within(screen.getByTestId('tabbar')).getByRole('link', { name: 'Ranks' }))
    await screen.findByTestId('screen-ranks')
    await act(() => router.navigate(-1))
    expect(await screen.findByTestId('screen-map')).toBeTruthy()
    expect(current()).toBe('Map')
    await act(() => router.navigate(-1))
    expect(await screen.findByTestId('screen-home')).toBeTruthy()
  })
})
