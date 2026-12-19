// WS-STUDIO screens over the fake client: a studio (S6), the content view
// (S7) and the add-content form (S20).
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'
import { SEED } from '@8bit/shared'

describe('studio (S6)', () => {
  it('shows a friend’s room, catchphrase, slots and list; a slot opens the content view', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/s/u_maya')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s studio' })).toBeTruthy()
    expect(screen.getByTestId('studio-bubble').textContent).toContain('Stretch it out!')
    expect(screen.getByTestId('studio-room').getAttribute('data-room')).toBe('loft')
    const list = await screen.findByTestId('studio-items')
    expect(within(list).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(
      expect.arrayContaining(['/c/it_maya_video', '/c/it_maya_song', '/c/it_maya_note']),
    )
    expect(screen.queryByRole('button', { name: 'Edit my studio' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Video: Stretch and anchor demo' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/it_maya_video'))
  })

  it('lists a coach’s published circuits with a save toggle', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/s/u_rio')
    const circuits = await screen.findByTestId('studio-circuits')
    const btn = await within(circuits).findByRole('button', { name: 'Ten-minute warm-up: saved to your library' })
    expect(btn.getAttribute('aria-pressed')).toBe('true')
    await user.click(btn)
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'ci_rio_warmup')).toBe(false))
    await user.click(await within(circuits).findByRole('button', { name: 'Save Ten-minute warm-up to your library' }))
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'ci_rio_warmup')).toBe(true))
  })

  it('edits my name, room, catchphrase, look and what is in the room', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/s/u_me')
    await user.click(await screen.findByRole('button', { name: 'Edit my studio' }))
    const name = screen.getByLabelText('Your name')
    await user.clear(name)
    expect((screen.getByRole('button', { name: 'Save my studio' }) as HTMLButtonElement).disabled).toBe(true)
    await user.type(name, 'Dee Jay')
    await user.click(screen.getByRole('button', { name: 'Rooftop' }))
    const phrase = screen.getByLabelText('Catchphrase')
    await user.clear(phrase)
    await user.type(phrase, 'x'.repeat(45))
    expect((phrase as HTMLInputElement).value).toHaveLength(40)
    await user.clear(phrase)
    await user.type(phrase, 'Triples all day')
    expect(screen.getByText('15/40')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Hair colour 4' }))
    await user.click(within(screen.getByRole('group', { name: 'Hair length' })).getByRole('button', { name: 'Long' }))
    await user.click(screen.getByRole('button', { name: 'Outfit colour 6' })) // black
    await user.click(screen.getByRole('button', { name: 'Shoes 2' })) // black
    // Chains: a slot opens once the one before has a chain; each tap goes gold, silver, off.
    expect((screen.getByTestId('chain-2') as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByTestId('chain-1'))
    await user.click(screen.getByTestId('chain-2'))
    await user.click(screen.getByTestId('chain-2'))
    await user.click(screen.getByTestId('chain-3'))
    await user.click(screen.getByTestId('chain-3'))
    await user.click(screen.getByTestId('chain-3'))
    expect(screen.getByTestId('chain-2').getAttribute('aria-label')).toBe('Chain 2: silver')
    await user.click(screen.getByLabelText('Show What I want to work on in my studio'))
    await user.click(screen.getByRole('button', { name: 'Save my studio' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Your studio' })).toBeTruthy()
    const me = (await client.me())!
    expect(me.displayName).toBe('Dee Jay')
    expect(me.studio.room).toBe('rooftop')
    expect(me.catchphrase).toBe('Triples all day')
    expect(me.sprite.hair).toBe('#d8b25a')
    expect(me.sprite.hairLong).toBe(true)
    expect(me.sprite.top).toBe('#2a2a31')
    expect(me.sprite.shoes).toBe('#2a2a31')
    expect(me.sprite.chains).toEqual(['gold', 'silver'])
    expect((await client.item('it_me_note'))!.inStudio).toBe(false)
    expect(screen.getByTestId('studio-room').getAttribute('data-room')).toBe('rooftop')
    expect(screen.getByTestId('studio-bubble').textContent).toContain('Triples all day')
  })

  it('an event page shows the event’s studio and items', async () => {
    renderApp('/e/ev_bop')
    const list = await screen.findByTestId('studio-items')
    expect(within(list).getByRole('link', { name: /Bop Night: lesson at 8/ }).getAttribute('href')).toBe('/c/it_bop_poster')
    expect(screen.getByRole('group', { name: 'Bop Night’s studio' })).toBeTruthy()
  })
})

describe('content view (S7)', () => {
  it('shows the item and toggles "Save to my library"', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/c/it_maya_song')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s record player' })).toBeTruthy()
    expect(screen.getByTestId('content-title').textContent).toBe('Slow groove for practice')
    expect(screen.getByText('#slow')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Shared by Maya: visit their studio' }).getAttribute('href')).toBe('/s/u_maya')
    const save = await screen.findByRole('button', { name: /Save to my library/ })
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false))
    await user.click(save)
    await waitFor(() => expect(screen.getByTestId('save-to-library').getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getByTestId('save-to-library').textContent).toContain('Saved to your library')
    expect((await client.library()).some((l) => l.id === 'it_maya_song')).toBe(true)
    await user.click(screen.getByTestId('save-to-library'))
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'it_maya_song')).toBe(false))
    // Not mine: report, not edit.
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Report' }))
    await user.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByText(/Thanks for telling us/)).toBeTruthy()
    expect(Object.values(client.db.reports)).toEqual([expect.objectContaining({ targetKind: 'item', targetId: 'it_maya_song' })])
  })

  it('makes clear that saving a drill adds it to smart drills', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/c/it_wren_walk')
    // Seeded as already saved.
    const btn = await screen.findByRole('button', { name: /In your library and smart drills/ })
    await user.click(btn)
    await waitFor(() => expect(screen.getByTestId('save-to-library').textContent).toContain('Save to library and smart drills'))
    expect(screen.getByText(/Drills you save join your smart drills/)).toBeTruthy()
    expect((await client.dueDrills(3600)).some((d) => d.item.id === 'it_wren_walk')).toBe(false)
  })

  it('lets the owner edit and remove', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/c/it_me_note')
    expect(await screen.findByRole('heading', { level: 1, name: 'Your notebook' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('/library/add?edit=it_me_note')
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Remove' }))
    await user.click(screen.getByRole('button', { name: 'Yes, remove it' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/s/u_me'))
    expect(await client.item('it_me_note')).toBeNull()
  })

  it('says so gently when an item can’t be seen', async () => {
    renderApp('/c/it_nope')
    expect(await screen.findByRole('heading', { level: 1, name: 'Nothing here' })).toBeTruthy()
  })

  it('from the first visit (?next=), Done carries on; off-site next is ignored', async () => {
    const { router } = renderApp('/c/it_wren_walk?next=/train')
    const done = await screen.findByTestId('content-done')
    expect(screen.getByTestId('save-to-library').className).not.toContain('btn-primary')
    fireEvent.click(done)
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
    renderApp('/c/it_wren_walk?next=//evil.example')
    await screen.findAllByTestId('save-to-library')
    expect(screen.queryByTestId('content-done')).toBeNull()
  })
})

describe('add content (S20)', () => {
  it('pastes a link, prefills from the unfurl, adds tags and saves to the content view', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library/add')
    const link = await screen.findByLabelText('Link')
    await act(async () => {
      fireEvent.paste(link)
      fireEvent.change(link, { target: { value: 'https://youtu.be/aqz-KE-bpKQ' } })
    })
    const preview = await screen.findByTestId('unfurl-preview')
    expect(preview.textContent).toContain('A YouTube video')
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('A YouTube video')
    expect(screen.getByRole('radio', { name: 'Video' }).getAttribute('aria-checked')).toBe('true')

    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Anchor study')
    const tags = screen.getByLabelText(/^Tags/)
    await user.type(tags, '#Anchor{Enter}musicality{Enter}')
    expect(within(screen.getByTestId('tag-chips')).getAllByRole('button').map((b) => b.textContent)).toEqual(['#anchor ×', '#musicality ×'])
    await user.click(screen.getByRole('radio', { name: 'Anyone with the link' }))
    await user.click(screen.getByRole('button', { name: 'Add it' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/c\/it_/))
    const id = router.state.location.pathname.slice(3)
    expect(await client.item(id)).toMatchObject({
      type: 'video', title: 'Anchor study', provider: 'youtube', url: 'https://youtu.be/aqz-KE-bpKQ',
      tags: ['anchor', 'musicality'], inStudio: true, visibility: 'public', owner: { kind: 'user', id: 'u_me' },
    })
  })

  it('from À la carte, + Add saves a drill to your training, not your studio', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library?for=train')
    await user.click(await screen.findByRole('link', { name: '+ Add' }))
    await waitFor(() => expect(router.state.location.search).toBe('?for=train'))
    expect(await screen.findByRole('heading', { name: 'Add to training' })).toBeTruthy()
    expect(screen.getAllByRole('radio', { name: /Drill|Video/ })).toHaveLength(2)
    expect(screen.queryByRole('radio', { name: 'Note' })).toBeNull()
    expect(screen.queryByRole('switch', { name: /studio/i })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Who can see it' })).toBeNull()
    await user.type(screen.getByLabelText('Title'), 'Kitchen anchors')
    await user.type(screen.getByLabelText(/^Length in seconds/), '90')
    await user.click(screen.getByRole('button', { name: 'Add it' }))
    await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/library?for=train'))
    const entry = (await client.library()).find((e) => e.item?.title === 'Kitchen anchors')
    expect(entry?.item).toMatchObject({ type: 'drill', inStudio: false })
    expect(await screen.findByText('Kitchen anchors')).toBeTruthy()
  })

  it('shows errors instead of saving an incomplete form, and a gentle note for a bad link', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/library/add')
    await user.click(await screen.findByRole('button', { name: 'Add it' }))
    expect(screen.getByText('Paste a link to the video.')).toBeTruthy()
    expect(screen.getByText('Give it a title.')).toBeTruthy()
    await user.type(screen.getByLabelText('Link'), 'not a link')
    await user.tab()
    expect(await screen.findByText(/doesn’t look like a web link/)).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'Drill' }))
    expect(screen.getByLabelText('Length in seconds')).toBeTruthy()
    expect(Object.keys(client.db.items)).toHaveLength(Object.keys(SEED.items).length)
  })

  it('edits an item I shared, reusing the form', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library/add?edit=it_me_note')
    const title = await screen.findByLabelText('Title')
    expect((title as HTMLInputElement).value).toBe('What I want to work on')
    expect(screen.getByRole('radio', { name: 'Note' }).getAttribute('aria-checked')).toBe('true')
    await user.clear(title)
    await user.type(title, 'Goals for winter')
    await user.click(screen.getByRole('switch', { name: /Show it in my studio/ }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/it_me_note'))
    expect(await client.item('it_me_note')).toMatchObject({ title: 'Goals for winter', inStudio: false, text: 'Anchors and keeping my frame.' })
  })

  it('won’t edit someone else’s item', async () => {
    renderApp('/library/add?edit=it_maya_note')
    expect(await screen.findByRole('heading', { level: 1, name: 'Can’t edit this' })).toBeTruthy()
  })
})

describe('your own studio', () => {
  it('has no +: adding is in Edit; Share my studio is the big button, and no Build a circuit', async () => {
    const user = userEvent.setup()
    renderApp('/s/u_me')
    const share = await screen.findByRole('link', { name: 'Share my studio' })
    expect(screen.queryByTestId('studio-add')).toBeNull()
    expect(share.className).toContain('btn-primary')
    expect(screen.queryByRole('link', { name: 'Build a circuit' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit my studio' }))
    expect((await screen.findByTestId('studio-add')).getAttribute('href')).toBe('/library/add?back=%2Fs%2Fu_me')
    await user.click(screen.getByTestId('studio-add'))
    expect((await screen.findByRole('link', { name: 'Back' })).getAttribute('href')).toBe('/s/u_me')
  })
})
