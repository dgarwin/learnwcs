// S25 Reminders: days, time and time zone save through saveSettings; email
// and text are shown as coming later and can't be turned on.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'

describe('Reminders screen', () => {
  it('shows push on, email and text coming later and disabled', async () => {
    renderApp('/settings/reminders')
    const push = await screen.findByRole('switch', { name: 'Push notifications' })
    expect(push.getAttribute('aria-checked')).toBe('true')
    for (const name of ['Email', 'Text message']) {
      const s = screen.getByRole('switch', { name })
      expect((s as HTMLButtonElement).disabled).toBe(true)
      expect(s.getAttribute('aria-checked')).toBe('false')
    }
    expect(screen.getAllByText('Coming later')).toHaveLength(2)
    expect(screen.getByText(/never at a missed day/)).toBeTruthy()
  })

  it('days, time and time zone save through saveSettings', async () => {
    const { client } = renderApp('/settings/reminders')
    const days = await screen.findByTestId('reminder-days')
    const tue = within(days).getByRole('button', { name: 'Tuesday' })
    expect(tue.getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(tue)
    await waitFor(() => expect(client.db.settings.u_me.reminders.days).toEqual(['mon', 'tue', 'wed', 'thu', 'sat']))
    expect(tue.getAttribute('aria-pressed')).toBe('true')

    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '07:15' } })
    await waitFor(() => expect(client.db.settings.u_me.reminders.time).toBe('07:15'))

    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Asia/Tokyo' } })
    await waitFor(() => expect(client.db.settings.u_me.reminders.tz).toBe('Asia/Tokyo'))
    await screen.findByText('Saved')
    // A change while push is on starts a fresh gentle schedule.
    expect(client.db.reminderState.u_me.gapDays).toBe(1)

    const device = Intl.DateTimeFormat().resolvedOptions().timeZone
    await userEvent.click(screen.getByRole('button', { name: /Use this phone’s time zone/ }))
    await waitFor(() => expect(client.db.settings.u_me.reminders.tz).toBe(device))
  })

  it('turning push off saves it', async () => {
    const { client } = renderApp('/settings/reminders')
    await userEvent.click(await screen.findByRole('switch', { name: 'Push notifications' }))
    await waitFor(() => expect(client.db.settings.u_me.reminders.push).toBe(false))
  })
})
