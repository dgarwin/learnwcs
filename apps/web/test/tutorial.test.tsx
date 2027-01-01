// The tutorial drill: every new dancer gets it; Train says to tap Smart
// practice, and each next step glows, with tips, until a session has it.
// And step 1: social dancer or competitor, and a competitor's level.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SKILLS, STARTER_DRILLS, TUTORIAL_CLIPS, TUTORIAL_ITEM, tutorialCircuit, tutorialItems } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT, readDraft, resetDraft, writeDraft } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { renderApp } from './render.tsx'

beforeEach(() => {
  resetDraft()
  localStorage.clear()
  // A camera to offer (never started here): Start recording shows.
  vi.stubGlobal('MediaRecorder', class { static isTypeSupported() { return true } })
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

async function newDancer() {
  const c = createFakeClient({ newUser: true })
  await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', starter: [] }, { random: () => 0.1 })
  return c
}

describe('the tutorial drill', () => {
  it('welcomes a new dancer once, then guides them through Smart practice by what glows and tips that pop up, to the drill and how it felt', async () => {
    const user = userEvent.setup()
    const c = await newDancer()
    const { router, unmount } = renderApp('/train', c)
    const welcome = await screen.findByTestId('tutorial-welcome')
    expect(within(welcome).getByRole('heading', { name: 'Congratulations!' })).toBeTruthy()
    expect(welcome.textContent).toContain('You’re taking steps to grow your dance.')
    expect(welcome.textContent).toContain('Tap the glowing buttons and text to go through the tutorial!')
    await user.click(within(welcome).getByRole('button', { name: 'Let’s go' }))
    expect(screen.queryByTestId('tutorial-welcome')).toBeNull()
    expect(screen.getByTestId('tutorial-hint').textContent).toBe('Tap Smart practice to start your tutorial.')
    expect(screen.getByTestId('way-smart').className).toContain('tutorial-glow')
    expect(screen.getByTestId('way-saved').className).not.toContain('tutorial-glow')

    // Smart practice: #tutorial is picked for you, so the tutorial drill is what's ticked. Tips pop up, one after another.
    await user.click(screen.getByTestId('way-smart'))
    await screen.findByTestId('smart-picks')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByTestId('tutorial-tips').dataset.step).toBe('smart')
    expect(screen.getAllByTestId('tutorial-tip')).toHaveLength(1)
    expect(screen.getAllByTestId('tutorial-tip').map((t) => t.textContent)).toEqual(['Smart practice picks drills for you. Optionally filter with tags (#) or configure our search (⚙️). Tap Start practice to continue!'])
    expect(screen.getByTestId('smart-tags').textContent).toContain('#tutorial')
    expect(screen.getByTestId(`smart-pick-${TUTORIAL_ITEM}`).getAttribute('aria-checked')).toBe('true')
    const ok = screen.getByTestId('smart-start')
    expect(ok.className).toContain('tutorial-glow')
    await user.click(ok)
    await waitFor(() => expect(router.state.location.pathname).toBe('/train/play'))

    // The drill: a video of all that. Start glows, then Complete (which shows once you've started).
    expect(await screen.findByText('Tutorial: Smart practice')).toBeTruthy()
    expect(screen.queryByTestId('player-next')).toBeNull()
    expect(screen.getByTestId('screen-start').className).toContain('tutorial-glow')
    expect(screen.getByTestId('tab-video').getAttribute('aria-selected')).toBe('true')
    await user.click(await screen.findByTestId('screen-start'))
    expect(screen.getByTestId('player-next').className).toContain('tutorial-glow')
    await user.click(await screen.findByTestId('player-next'))

    // Done: its difficulty glows until it's marked; then the tutorial is complete.
    const rate = await screen.findByTestId('rate-drills')
    expect(screen.getByTestId('tutorial-rate-hint')).toBeTruthy()
    const rows = within(rate).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0].className).toContain('tutorial-glow')
    expect(screen.getByTestId('tutorial-rate-hint').textContent).toBe('Last step: mark how the drill felt and add practice notes.')
    // The pencil glows too, until there's a note.
    expect(within(rows[0]).getByRole('button', { name: /^Write a note/ }).className).toContain('tutorial-glow')
    await user.click(within(rows[0]).getAllByRole('button')[1])
    expect((await screen.findByTestId('tutorial-done')).textContent).toContain('Tutorial complete!')
    expect(screen.getByRole('link', { name: 'Done' }).className).toContain('tutorial-glow')
    unmount()

    // Back on Train: no welcome, no hint, no glow.
    renderApp('/train', c)
    await waitFor(() => expect(screen.getByTestId('part-practice').dataset.ready).toBe('yes'))
    expect(screen.queryByTestId('tutorial-welcome')).toBeNull()
    expect(screen.queryByTestId('tutorial-hint')).toBeNull()
    expect(screen.getByTestId('way-smart').className).not.toContain('tutorial-glow')
  })

  it('the welcome shows once: closed, it stays closed while the tutorial waits', async () => {
    const user = userEvent.setup()
    const c = await newDancer()
    const first = renderApp('/train', c)
    await user.click(await screen.findByTestId('tutorial-welcome-go'))
    first.unmount()
    renderApp('/train', c)
    expect(await screen.findByTestId('tutorial-hint')).toBeTruthy()
    expect(screen.queryByTestId('tutorial-welcome')).toBeNull()
  })

  it('once a session has it, no hint and no glow', async () => {
    const c = await newDancer()
    await c.logSession({ startedAt: '2026-12-26T10:00:00.000Z', seconds: 60, kind: 'item', items: [TUTORIAL_ITEM], tz: 'UTC' })
    renderApp('/train', c)
    await waitFor(() => expect(screen.getByTestId('part-practice').dataset.ready).toBe('yes'))
    expect(screen.queryByTestId('tutorial-hint')).toBeNull()
    expect(screen.getByTestId('way-smart').className).not.toContain('tutorial-glow')
  })

  it('someone without it (signed up before it existed) sees Train as it was', async () => {
    renderApp('/train', createFakeClient())
    await waitFor(() => expect(screen.getByTestId('part-practice').dataset.ready).toBe('yes'))
    expect(screen.queryByTestId('tutorial-hint')).toBeNull()
  })

  it('is listed on Pick drills to start, ticked, and not a button; then the ten drills, the same for every level', async () => {
    const user = userEvent.setup()
    writeDraft({ ...DEFAULT_DRAFT, competitor: true, level: 'allstar' })
    renderApp('/start/drills', createFakeClient({ newUser: true }))
    const row = await screen.findByTestId('starter-tutorial')
    expect(row.tagName).not.toBe('BUTTON')
    expect(row.textContent).toContain('always included')
    // Five skills, two drills each; none picked to begin with.
    for (const s of SKILLS) {
      const group = screen.getByRole('group', { name: s.label })
      // Two drills, and an ⓘ saying what Train WCS means by it.
      expect(within(group).getAllByRole('button', { name: new RegExp(`^${s.label}: `) })).toHaveLength(2)
      expect(within(group).getByRole('button', { name: `About ${s.label}` })).toBeTruthy()
    }
    const drills = STARTER_DRILLS.map((d) => screen.getByTestId(`starter-${d.id}`))
    expect(drills.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true)
    // Tapping one adds it and says what it is.
    await user.click(screen.getByRole('button', { name: 'Style: non-swing' }))
    await user.click(screen.getByRole('button', { name: 'Frame: stretch' }))
    expect(screen.getByTestId('starter-about').textContent).toBe(STARTER_DRILLS[0].blurb)
    await user.click(screen.getByRole('button', { name: 'Next: add 2 drills' }))
    expect(readDraft().starter).toEqual(['it_skill_frame_stretch', 'it_skill_char_triples'])
  })

  it('step 1 asks no role, level or experience; you pick your move, and your dancer dances it', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/start', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-start-dancer')
    for (const name of ['I dance', 'I’m a', 'Danced', 'My level']) expect(screen.queryByRole('group', { name })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Competitor' })).toBeNull()
    const moves = screen.getByRole('group', { name: 'Your move' })
    expect(within(moves).getAllByRole('button')).toHaveLength(5)
    expect(screen.getByTestId('maker-move-floss').getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByTestId('maker-move-carlton'))
    expect(readDraft().move).toBe('carlton')
    // Skin starts cartoon yellow; each tap on Skin or Hair is the next colour, round and back.
    expect(readDraft().sprite.skin).toBe('#ffd90f')
    const skin = screen.getByTestId('maker-skin')
    expect(skin.getAttribute('aria-label')).toBe('Skin tone 1 of 7, tap to change')
    for (let i = 0; i < 3; i++) await user.click(skin)
    await user.click(screen.getByTestId('maker-hair'))
    expect(readDraft().sprite).toMatchObject({ skin: '#c98b62', hair: '#8a5a2b' })
    for (let i = 0; i < 4; i++) await user.click(skin)
    expect(readDraft().sprite.skin).toBe('#ffd90f')
    await user.click(within(screen.getByRole('group', { name: 'Hair length' })).getByRole('button', { name: 'Bald' }))
    expect(readDraft().sprite).toMatchObject({ bald: true, hairLong: false })
    expect(screen.queryByTestId('maker-hair')).toBeNull()
    await user.click(within(screen.getByRole('group', { name: 'Hair length' })).getByRole('button', { name: 'Long' }))
    expect(readDraft().sprite.bald).toBeUndefined()
    expect(readDraft().sprite.hairLong).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/start/drills'))
  })
})

describe('step 1: levels', () => {
  it('the level is saved on the profile', async () => {
    const c = createFakeClient({ newUser: true })
    await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', competitor: true, level: 'novice', starter: [] }, { random: () => 0.1 })
    expect((await c.me())?.level).toBe('novice')
  })
})

describe('the tutorial clips', () => {
  it('the tutorial drill shows a clip of Smart practice, served with the app, silent, on a loop once they tap play', async () => {
    const { existsSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    // The web app's public folder, whether the tests run from the repo or from apps/web.
    const pub = [resolve('apps/web/public'), resolve('public')].find((d) => existsSync(d))!
    const items = tutorialItems()
    for (const s of tutorialCircuit().steps) {
      const it = items[s.itemId]
      expect(it.provider).toBe('file')
      expect(it.url!.startsWith(TUTORIAL_CLIPS)).toBe(true)
      const path = new URL(it.url!).pathname
      expect(existsSync(`${pub}${path}`), path).toBe(true)
    }
    renderApp(`/c/${TUTORIAL_ITEM}`, createFakeClient())
    const video = (await screen.findByTestId('drill-video')).querySelector('video')!
    expect(video.getAttribute('src')).toBe('/landing/smart.mp4')
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    // Not until they tap play.
    expect(video.autoplay).toBe(false)
    expect(video.controls).toBe(true)
    expect(video.getAttribute('poster')).toBe(video.getAttribute('src')!.replace(/\.mp4$/, '.webp'))
  })
})

describe('the tutorial drill, practiced again', () => {
  it('a second practice of the tutorial drill starts with an empty note', async () => {
    const user = userEvent.setup()
    const c = await newDancer()
    const { router } = renderApp(`/train/play?item=${TUTORIAL_ITEM}`, c)
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    const rate = await screen.findByTestId('rate-drills')
    await user.click(within(rate).getByRole('button', { name: /^Write a note/ }))
    await user.type(within(rate).getByRole('textbox'), 'First time')
    await user.click(within(rate).getAllByRole('button')[1])
    await user.click(screen.getByRole('link', { name: 'Done' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/train'))
    await new Promise((r) => setTimeout(r, 1100))
    await router.navigate(`/train/play?item=${TUTORIAL_ITEM}`)
    await user.click(await screen.findByTestId('screen-start'))
    await user.click(await screen.findByTestId('player-next'))
    const rate2 = await screen.findByTestId('rate-drills')
    const pencil = within(rate2).getByRole('button', { name: /^Write a note/ })
    // Ordinary practice now: no glow, no tutorial hint, and a fresh note.
    expect(pencil.className).not.toContain('tutorial-glow')
    expect(within(rate2).getAllByRole('listitem')[0].className).not.toContain('tutorial-glow')
    expect(screen.queryByTestId('tutorial-rate-hint')).toBeNull()
    await user.click(pencil)
    expect((within(rate2).getByRole('textbox') as HTMLTextAreaElement).value).toBe('')
  })
})
