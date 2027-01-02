// WS-STUDIO screens over the fake client: a studio (S6), the content view
// (S7) and the add-content form (S20).
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from './render.tsx'
import { createFakeClient } from '../src/data/fake.ts'
import { SEED } from '@8bit/shared'

describe('studio (S6)', () => {
  it('shows a friend’s room, catchphrase, shelf and list: collections first, then drills', async () => {
    const { router } = renderApp('/s/u_maya')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s studio' })).toBeTruthy()
    expect(screen.getByTestId('studio-bubble').textContent).toContain('Stretch it out!')
    expect(screen.getByTestId('studio-room').getAttribute('data-room')).toBe('loft')
    // Her public drills and collections, listed like a library: newest first, each with Save.
    const list = await screen.findByTestId('library-list')
    await waitFor(() => expect(within(list).getAllByRole('link').length).toBe(3))
    expect(within(list).getAllByRole('link').map((l) => l.getAttribute('href')).sort()).toEqual(['/c/it_maya_bop', '/c/it_maya_stretch', '/circuits/ci_maya_anchors'])
    expect(within(list).getByRole('button', { name: /Anchor practice/ }).textContent).toMatch(/^Save/)
    expect(screen.getByTestId('library-search')).toBeTruthy()
    expect(screen.queryByTestId('library-add')).toBeNull()
    expect(screen.getByTestId('studio-room').querySelector('g[data-shelf]')?.getAttribute('data-shelf')).toBe('book drill drill')
    expect(screen.getByTestId('studio-shelf').textContent).toBe('On the shelf: 1 collection and 2 drills')
    // The room is a picture: the list opens things.
    expect(within(screen.getByTestId('studio-room')).queryAllByRole('button')).toEqual([])
    expect(screen.queryByRole('button', { name: 'Edit my studio' })).toBeNull()
    expect(router.state.location.pathname).toBe('/s/u_maya')
  })

  it('a friend sees only what you made public', async () => {
    const { client } = renderApp('/s/u_maya')
    await screen.findByTestId('library-list')
    // As Maya would see Dani: her private drill is not there.
    client.db.items.it_maya_bop.visibility = 'private'
    expect((await client.items({ kind: 'user', id: 'u_maya' })).map((i) => i.id)).toEqual(['it_maya_stretch'])
  })

  it('lists a coach’s drills and collections with a save toggle, and searches them', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/s/u_rio')
    const circuits = await screen.findByTestId('library-list')
    const btn = await within(circuits).findByRole('button', { name: 'Ten-minute warm-up: saved to your library' })
    expect(btn.getAttribute('aria-pressed')).toBe('true')
    await user.click(btn)
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'ci_rio_warmup')).toBe(false))
    await user.click(await within(circuits).findByRole('button', { name: 'Save Ten-minute warm-up to your library' }))
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'ci_rio_warmup')).toBe(true))
    // A drill saves the same way.
    expect(within(circuits).getByTestId('save-it_rio_anchor').textContent).toBe('Saved')
    // Search, like your own library.
    await user.type(screen.getByTestId('library-search'), 'warm')
    await waitFor(() => expect(within(circuits).getAllByRole('listitem').map((li) => li.getAttribute('data-testid'))).toEqual(['lib-ci_rio_warmup']))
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
    await user.click(screen.getByRole('button', { name: 'Pants 4' })) // khaki
    await user.click(within(screen.getByRole('group', { name: 'Shirt' })).getByRole('button', { name: 'Crop top' }))
    // Chains: a slot opens once the one before has a chain; each tap goes gold, silver, off.
    expect((screen.getByTestId('chain-2') as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByTestId('chain-1'))
    await user.click(screen.getByTestId('chain-2'))
    await user.click(screen.getByTestId('chain-2'))
    expect(screen.queryByTestId('chain-3')).toBeNull() // two at most
    expect(screen.getByTestId('chain-2').getAttribute('aria-label')).toBe('Chain 2: silver')
    await user.click(within(screen.getByTestId('studio-public')).getByLabelText('Make Keep my frame public'))
    await user.click(screen.getByRole('button', { name: 'Save my studio' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Your studio' })).toBeTruthy()
    const me = (await client.me())!
    expect(me.displayName).toBe('Dee Jay')
    expect(me.studio.room).toBe('rooftop')
    expect(me.catchphrase).toBe('Triples all day')
    expect(me.sprite.hair).toBe('#d8b25a')
    expect(me.sprite.bottom).toBe('#b59a6a')
    expect(me.sprite.crop).toBe(true)
    expect(me.sprite.hairLong).toBe(true)
    expect(me.sprite.top).toBe('#2a2a31')
    expect(me.sprite.shoes).toBe('#2a2a31')
    expect(me.sprite.chains).toEqual(['gold', 'silver'])
    expect((await client.item('it_me_frame'))!.visibility).toBe('public')
    expect(screen.getByTestId('studio-shelf').textContent).toContain('1 drill')
    expect(screen.getByTestId('studio-room').getAttribute('data-room')).toBe('rooftop')
    expect(screen.getByTestId('studio-bubble').textContent).toContain('Triples all day')
  })

  it('an event page shows the event’s studio and items', async () => {
    renderApp('/e/ev_bop')
    const list = await screen.findByTestId('studio-items')
    expect(within(list).getByRole('link', { name: /Bop Night warm-up/ }).getAttribute('href')).toBe('/c/it_bop_warmup')
    expect(screen.getByRole('group', { name: 'Bop Night’s studio' })).toBeTruthy()
  })
})

describe('content view (S7)', () => {
  it('shows the item and toggles "Save to my library"', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/c/it_maya_stretch')
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s drill' })).toBeTruthy()
    expect(screen.getByTestId('content-title').textContent).toBe('Stretch and anchor')
    expect(screen.getByText('Drill')).toBeTruthy()
    expect(screen.getByTestId('media-drill').textContent).toContain('Breathe on 5.')
    expect(screen.getByText('#stretch')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Shared by Maya: visit their studio' }).getAttribute('href')).toBe('/s/u_maya')
    const save = await screen.findByRole('button', { name: /^Save to my library/ })
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false))
    await user.click(save)
    await waitFor(() => expect(screen.getByTestId('save-to-library').getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getByTestId('save-to-library').textContent).toContain('Saved to your library')
    expect((await client.library()).some((l) => l.id === 'it_maya_stretch')).toBe(true)
    await user.click(screen.getByTestId('save-to-library'))
    await waitFor(async () => expect((await client.library()).some((l) => l.id === 'it_maya_stretch')).toBe(false))
    // Not mine: report, not edit.
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Report' }))
    await user.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByText(/Thanks for telling us/)).toBeTruthy()
    expect(Object.values(client.db.reports)).toEqual([expect.objectContaining({ targetKind: 'item', targetId: 'it_maya_stretch' })])
  })

  it('saving a drill puts it in your library, for Practice', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/c/it_wren_walk')
    // Seeded as already saved.
    const btn = await screen.findByRole('button', { name: /Saved to your library/ })
    expect(screen.queryByText(/It’s in your library/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'About Save to my library' }))
    expect(screen.getByRole('dialog').textContent).toMatch(/It’s in your library and on Practice/)
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    await user.click(btn)
    await waitFor(() => expect(screen.getByTestId('save-to-library').textContent).toContain('Save to my library'))
    expect(client.db.library['u_me/it_wren_walk']).toBeUndefined()
  })

  it('lets the owner edit and delete', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/c/it_me_frame')
    expect(await screen.findByRole('heading', { level: 1, name: 'Your drill' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Edit' }).getAttribute('href')).toBe('/library/add?edit=it_me_frame')
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Delete drill' }))
    // A second tap to be sure; Keep it backs out.
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(await client.item('it_me_frame')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Delete drill' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete it' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(await client.item('it_me_frame')).toBeNull()
    expect(client.db.library['u_me/it_me_frame']).toBeUndefined()
  })

  it('the drill editor can delete your drill too; not someone else’s', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library/add?edit=it_me_frame')
    await user.click(await screen.findByTestId('delete-drill'))
    await user.click(screen.getByRole('button', { name: 'Yes, delete it' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(await client.item('it_me_frame')).toBeNull()
  })

  it('a collection you made: delete it from its page or its editor; its drills stay', async () => {
    const user = userEvent.setup()
    const mine = createFakeClient()
    mine.db.circuits.ci_me_warmup = { owner: { kind: 'user', id: 'u_me' }, name: 'My warm-up', steps: [{ itemId: 'it_me_frame', seconds: 60 }], published: false, totalSec: 60, createdAt: '2026-11-12T12:00:00.000Z' }
    mine.db.library['u_me/ci_me_warmup'] = { kind: 'circuit', id: 'ci_me_warmup', tags: [], savedAt: '2026-11-12T12:00:00.000Z' }
    const { client, router } = renderApp('/circuits/ci_me_warmup', mine)
    await user.click(await screen.findByTestId('delete-collection'))
    expect(screen.getByTestId('delete-collection-confirm').textContent).toContain('Its drills stay in your library.')
    await user.click(screen.getByRole('button', { name: 'Yes, delete it' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/library'))
    expect(client.db.circuits.ci_me_warmup).toBeUndefined()
    expect(client.db.library['u_me/ci_me_warmup']).toBeUndefined()
    expect(client.db.items.it_me_frame).toBeDefined()
  })

  it('someone else’s collection has no Delete', async () => {
    renderApp('/circuits/ci_maya_anchors')
    await screen.findByTestId('circuit-drills')
    expect(screen.queryByTestId('delete-collection')).toBeNull()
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
  it('adds a drill with a name, how-to, length and tags, and opens it', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library/add')
    expect(await screen.findByRole('heading', { name: 'Add a drill' })).toBeTruthy()
    // Drills only: no link, no type to pick.
    expect(screen.queryByLabelText('Link')).toBeNull()
    expect(screen.queryByRole('radio', { name: /Video|Note|Song/ })).toBeNull()
    await user.type(screen.getByLabelText(/^Link/), 'https://youtu.be/TESTVIDEO01')
    await user.type(screen.getByLabelText('Name'), 'Anchor study')
    await user.type(screen.getByLabelText('Instructions'), 'Triple, triple, settle.')
    // No length to set: drills are counted, not timed.
    expect(screen.queryByLabelText(/Length/)).toBeNull()
    const tags = screen.getByLabelText(/^Other tags/)
    await user.type(tags, '#Anchor{Enter}musicality{Enter}')
    // Typed, a Discover tag turns on its button; your own tags are the chips.
    expect(within(screen.getByTestId('tag-chips')).getAllByRole('button').map((b) => b.textContent)).toEqual(['#anchor ×'])
    expect(screen.getByTestId('key-tag-musicality').getAttribute('aria-pressed')).toBe('true')
    // Discover tags are only the five, each a tap.
    const key = screen.getByRole('group', { name: 'Discover tags' })
    expect(within(key).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent)).toEqual(['#frame', '#locomotion', '#timing', '#musicality', '#style'])
    await user.click(screen.getByTestId('key-tag-timing'))
    await user.click(screen.getByTestId('key-tag-timing'))
    expect(screen.getByTestId('key-tag-timing').getAttribute('aria-pressed')).toBe('false')
    await user.click(screen.getByTestId('key-tag-frame'))
    // One choice: Make public (anyone, and your shelf) or not (only you). It starts off.
    expect(screen.queryByRole('radiogroup', { name: 'Who can see it' })).toBeNull()
    const pub = screen.getByRole('switch', { name: 'Make public' })
    expect(pub.getAttribute('aria-checked')).toBe('false')
    await user.click(pub)
    await user.click(screen.getByRole('button', { name: 'Add drill' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/c\/it_/))
    const id = router.state.location.pathname.slice(3)
    expect(await client.item(id)).toMatchObject({
      type: 'drill', title: 'Anchor study', text: 'Triple, triple, settle.',
      tags: ['anchor', 'musicality', 'frame'], inStudio: true, visibility: 'public', owner: { kind: 'user', id: 'u_me' },
    })
  })

  it('from the library, + Add drill saves a drill to your training, not your studio', async () => {
    const user = userEvent.setup()
    const { client, router } = renderApp('/library')
    await user.click(await screen.findByRole('button', { name: '+ Add' }))
    await user.click(await screen.findByRole('link', { name: 'Drill' }))
    await waitFor(() => expect(router.state.location.search).toBe('?for=train'))
    expect(await screen.findByRole('heading', { name: 'Add a drill' })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: 'Make public' })).toBeNull()
    await user.type(screen.getByLabelText(/^Link/), 'https://youtu.be/TESTVIDEO01')
    await user.type(screen.getByLabelText('Name'), 'Kitchen anchors')
    await user.click(screen.getByRole('button', { name: 'Add drill' }))
    await waitFor(() => expect(`${router.state.location.pathname}${router.state.location.search}`).toBe('/library'))
    const entry = (await client.library()).find((e) => e.item?.title === 'Kitchen anchors')
    expect(entry?.item).toMatchObject({ type: 'drill', visibility: 'private' })
    expect(await screen.findByText('Kitchen anchors')).toBeTruthy()
  })

  it('shows errors instead of saving an incomplete form', async () => {
    const user = userEvent.setup()
    const { client } = renderApp('/library/add')
    await user.click(await screen.findByRole('button', { name: 'Add drill' }))
    expect(screen.getByText('Give it a name.')).toBeTruthy()
    expect(Object.keys(client.db.items)).toHaveLength(Object.keys(SEED.items).length)
  })

  it('edits an item I shared, reusing the form; making it private takes its link down', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    client.db.items.it_me_frame = { ...client.db.items.it_me_frame, visibility: 'public', inStudio: true }
    await client.share({ kind: 'drill', title: 'Keep my frame', drills: [{ title: 'Keep my frame' }] }, 'd-u_me-it_me_frame')
    const { router } = renderApp('/library/add?edit=it_me_frame', client)
    const title = await screen.findByLabelText('Name')
    expect((title as HTMLInputElement).value).toBe('Keep my frame')
    await user.clear(title)
    await user.type(title, 'Goals for winter')
    // A drill doesn't need a link, but one that isn't a web link is caught.
    await user.type(screen.getByLabelText(/^Link/), 'not a link')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText(/That isn’t a web link/)).toBeTruthy()
    await user.clear(screen.getByLabelText(/^Link/))
    const pub = screen.getByRole('switch', { name: 'Make public' })
    expect(pub.getAttribute('aria-checked')).toBe('true')
    await user.click(pub)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/c/it_me_frame'))
    expect(await client.item('it_me_frame')).toMatchObject({ title: 'Goals for winter', visibility: 'private', inStudio: false, text: 'Anchors, keeping my frame.' })
    expect(await client.shared('d-u_me-it_me_frame')).toBeNull()
  })

  it('won’t edit someone else’s item', async () => {
    renderApp('/library/add?edit=it_maya_bop')
    expect(await screen.findByRole('heading', { level: 1, name: 'Can’t edit this' })).toBeTruthy()
  })
})

describe('your own studio', () => {
  it('has no +: adding is in Edit; Share my studio is the big button, and no Build a collection', async () => {
    const user = userEvent.setup()
    renderApp('/s/u_me')
    const share = await screen.findByRole('link', { name: 'Share my studio' })
    expect(screen.queryByTestId('studio-add')).toBeNull()
    expect(share.className).toContain('btn-primary')
    expect(screen.queryByRole('link', { name: 'Build a collection' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit my studio' }))
    expect((await screen.findByTestId('studio-add')).getAttribute('href')).toBe('/library/add?back=%2Fs%2Fu_me')
    await user.click(screen.getByTestId('studio-add'))
    expect((await screen.findByRole('link', { name: 'Back' })).getAttribute('href')).toBe('/s/u_me')
  })
})

describe('a drill by someone whose profile you can’t see', () => {
  it('says just “Drill”, with no made-up name', async () => {
    const { createFakeClient } = await import('../src/data/fake.ts')
    const client = createFakeClient()
    delete client.db.users.u_maya
    renderApp('/c/it_maya_stretch', client)
    expect(await screen.findByRole('heading', { level: 1, name: 'Drill' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/A dancer/)
    expect(screen.queryByRole('link', { name: /Shared by/ })).toBeNull()
  })
})

describe('a public drill carries its owner’s name', () => {
  it('saved public, it has your name; private, it has none; and the page shows it to people who aren’t friends', async () => {
    const { createFakeClient } = await import('../src/data/fake.ts')
    const client = createFakeClient()
    const me = await client.me()
    const pub = await client.saveItem({ type: 'drill', title: 'Mine', tags: [], inStudio: false, visibility: 'public' })
    expect(pub.ownerName).toBe(me!.displayName)
    const priv = await client.saveItem({ type: 'drill', title: 'Hidden', tags: [], inStudio: false, visibility: 'private' }, pub.id)
    expect(priv.ownerName).toBeUndefined()

    // Maya's public drill, seen by someone who can't read her profile.
    client.db.items.it_maya_stretch.ownerName = 'Maya'
    delete client.db.users.u_maya
    renderApp('/c/it_maya_stretch', client)
    expect(await screen.findByRole('heading', { level: 1, name: 'Maya’s drill' })).toBeTruthy()
  })
})

describe('Show in Discover: opt-in, for each drill', () => {
  it('a public drill isn’t in Discover until you turn it on; private takes it out again', async () => {
    const user = userEvent.setup()
    const client = createFakeClient()
    // Someone else's public drill that isn't in Discover: Discover doesn't list it.
    client.db.items.it_rio_lead.discover = false
    expect((await client.discoverDrills()).map((d) => d.id)).not.toContain('it_rio_lead')

    // Your own drill: no Discover switch while private.
    renderApp('/c/it_me_frame', client)
    await screen.findByTestId('make-public')
    expect(screen.queryByTestId('show-discover')).toBeNull()
    await user.click(screen.getByTestId('make-public'))
    const sw = await screen.findByTestId('show-discover')
    expect(sw.getAttribute('aria-checked')).toBe('false')
    expect(client.db.items.it_me_frame.visibility).toBe('public')
    expect(client.db.items.it_me_frame.discover).toBeUndefined()

    await user.click(sw)
    await waitFor(() => expect(client.db.items.it_me_frame.discover).toBe(true))
    await waitFor(() => expect(screen.getByTestId('show-discover').getAttribute('aria-checked')).toBe('true'))
    // On, but not ready: it says what's missing, and Discover doesn't list it yet.
    const it = client.db.items.it_me_frame
    const hint = screen.getByTestId('show-discover-hint').textContent ?? ''
    if (!it.tags.some((t) => ['frame', 'locomotion', 'timing', 'musicality', 'style'].includes(t))) expect(hint).toContain('a special tag')
    if (!it.url) expect(hint).toContain('a video')
    if ((it.text ?? '').length < 100) expect(hint).toContain('instructions of 100+ characters')

    // Private again: out of Discover too.
    await user.click(screen.getByTestId('make-public'))
    await waitFor(() => expect(client.db.items.it_me_frame.visibility).toBe('private'))
    expect(client.db.items.it_me_frame.discover).toBe(false)
    expect(screen.queryByTestId('show-discover')).toBeNull()
  })
})
