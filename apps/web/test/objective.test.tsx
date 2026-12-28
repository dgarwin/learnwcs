import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { planImport } from '../src/features/import/sheet.ts'
import { validateForm, emptyForm } from '../src/features/library/addContentForm.ts'
import { renderApp } from './render.tsx'

describe('a drill’s objective', () => {
  it('is saved with the drill and shows on its page, above the instructions', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/library/add?for=train')
    await user.type(await screen.findByLabelText('Name'), 'Anchor hold')
    await user.type(screen.getByLabelText('Objective'), 'Keep my frame steady through the anchor')
    await user.type(screen.getByLabelText('Instructions'), 'Triple, triple, settle.')
    await user.click(screen.getByRole('button', { name: 'Add drill' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    await user.click((await screen.findAllByRole('link', { name: /Anchor hold/ }))[0])
    const card = await screen.findByTestId('media-drill')
    expect(within(card).getByTestId('drill-objective').textContent).toContain('Keep my frame steady through the anchor')
    expect(within(card).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Objective', 'Instructions'])
  })

  it('is limited to 300 characters', () => {
    const r = validateForm({ ...emptyForm(), title: 'X', objective: 'a'.repeat(301) })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.objective).toMatch(/under 301/)
  })

  it('comes from an Objective column when importing', () => {
    const plan = planImport([['Drill', 'Objective', 'How to'], ['Wall sit', 'Find stretch', 'Sit back']])
    expect(plan.groups[0].drills[0]).toMatchObject({ title: 'Wall sit', objective: 'Find stretch', text: 'Sit back' })
  })
})

describe('field help', () => {
  it('is behind an ⓘ that opens a pop-up, not printed under each field', async () => {
    const user = userEvent.setup()
    renderApp('/library/add?for=train')
    await screen.findByLabelText('Name')
    expect(screen.queryByText(/In Spotify, tap Share, then Copy link/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'About Song' }))
    const dialog = screen.getByRole('dialog', { name: 'Song' })
    expect(dialog.textContent).toMatch(/In Spotify, tap Share, then Copy link/)
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Got it' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'About Song' }))
  })
})
