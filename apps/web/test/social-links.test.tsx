import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { linkLabel, normalizeLink } from '../src/features/studio/socials.ts'
import { renderApp } from './render.tsx'

describe('social links', () => {
  it('names the site and the @name', () => {
    expect(linkLabel('https://www.instagram.com/maya.dances/')).toBe('Instagram @maya.dances')
    expect(linkLabel('https://tiktok.com/@maya')).toBe('TikTok @maya')
    expect(linkLabel('https://www.youtube.com/watch?v=abc')).toBe('YouTube')
    expect(linkLabel('https://mayadances.com/about')).toBe('mayadances.com')
  })

  it('adds https and refuses what is not a link', () => {
    expect(normalizeLink('instagram.com/maya')).toBe('https://instagram.com/maya')
    expect(normalizeLink('http://tiktok.com/@maya')).toBe('https://tiktok.com/@maya')
    expect(normalizeLink('  ')).toBeNull()
    expect(normalizeLink('maya')).toBeNull()
    expect(normalizeLink('javascript:alert(1)')).toBeNull()
  })

  it('you add links when editing your studio, and they show there', async () => {
    const user = userEvent.setup()
    renderApp('/s/u_me')
    await user.click(await screen.findByTestId('studio-edit'))
    await user.type(screen.getByTestId('edit-link-0'), 'instagram.com/rio')
    await user.type(screen.getByTestId('edit-link-1'), 'not a link')
    expect(screen.getByRole('alert').textContent).toMatch(/doesn’t look like a link/)
    expect((screen.getByRole('button', { name: /save/i }) as HTMLButtonElement).disabled).toBe(true)
    await user.clear(screen.getByTestId('edit-link-1'))
    await user.click(screen.getByRole('button', { name: /save/i }))
    const links = await screen.findByTestId('studio-links')
    const a = within(links).getByRole('link', { name: /Instagram @rio/ })
    expect(a.getAttribute('href')).toBe('https://instagram.com/rio')
    expect(a.getAttribute('target')).toBe('_blank')
    await waitFor(() => expect(screen.queryByTestId('studio-edit')).toBeTruthy())
  })
})
