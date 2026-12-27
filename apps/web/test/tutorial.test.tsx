// The tutorial drill: every new dancer gets it; Train says to tap Start
// practice, and the button and the drill glow, until a session has it.
// And step 1: social dancer or competitor, and a competitor's level.
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { SKILLS, STARTER_DRILLS, TUTORIAL_CIRCUIT, TUTORIAL_ITEM } from '@8bit/shared'
import { createFakeClient } from '../src/data/fake.ts'
import { DEFAULT_DRAFT, readDraft, resetDraft, writeDraft } from '../src/features/onboarding/draft.ts'
import { finishOnboarding } from '../src/features/onboarding/finish.ts'
import { renderApp } from './render.tsx'

beforeEach(() => { resetDraft() })

async function newDancer() {
  const c = createFakeClient({ newUser: true })
  await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', starter: [] }, { random: () => 0.1 })
  return c
}

describe('the tutorial drill', () => {
  it('Train says to tap Start practice, which glows, and the tutorial glows first on Practice', async () => {
    const user = userEvent.setup()
    renderApp('/train', await newDancer())
    expect((await screen.findByTestId('tutorial-hint')).textContent).toBe('Click Start practice for your tutorial.')
    expect(screen.getByTestId('start-practice').className).toContain('tutorial-glow')
    await user.click(screen.getByTestId('start-practice'))
    const list = await screen.findByTestId('practice-list')
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0].dataset.testid).toBe(`pick-${TUTORIAL_CIRCUIT}`))
    expect(screen.getByTestId(`pick-${TUTORIAL_CIRCUIT}`).className).toContain('tutorial-glow')
  })

  it('once a session has it, no hint and no glow', async () => {
    const c = await newDancer()
    await c.logSession({ startedAt: '2026-12-26T10:00:00.000Z', seconds: 60, kind: 'item', items: [TUTORIAL_ITEM], tz: 'UTC' })
    renderApp('/train', c)
    await screen.findByTestId('library-summary')
    await waitFor(() => expect(screen.getByTestId('library-summary').textContent).not.toBe('…'))
    expect(screen.queryByTestId('tutorial-hint')).toBeNull()
    expect(screen.getByTestId('start-practice').className).not.toContain('tutorial-glow')
  })

  it('someone without it (signed up before it existed) sees Train as it was', async () => {
    renderApp('/train', createFakeClient())
    await waitFor(() => expect(screen.getByTestId('library-summary').textContent).not.toBe('…'))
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
      expect(within(group).getAllByRole('button')).toHaveLength(2)
    }
    const drills = STARTER_DRILLS.map((d) => screen.getByTestId(`starter-${d.id}`))
    expect(drills.every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true)
    // Tapping one adds it and says what it is.
    await user.click(screen.getByRole('button', { name: 'Character: triple steps' }))
    await user.click(screen.getByRole('button', { name: 'Frame: stretch' }))
    expect(screen.getByTestId('starter-about').textContent).toBe(STARTER_DRILLS[0].blurb)
    await user.click(screen.getByRole('button', { name: 'Next: add 2 drills' }))
    expect(readDraft().starter).toEqual(['it_skill_frame_stretch', 'it_skill_char_triples'])
  })

  it('a social dancer is asked what they have danced', async () => {
    const user = userEvent.setup()
    renderApp('/start', createFakeClient({ newUser: true }))
    const group = await screen.findByRole('group', { name: 'Danced' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Social', 'WCS', 'Solo', 'None'])
    await user.click(within(group).getByRole('button', { name: 'WCS' }))
    expect(readDraft().experience).toBe('wcs')
    await user.click(screen.getByRole('button', { name: 'Competitor' }))
    expect(screen.queryByRole('group', { name: 'Danced' })).toBeNull()
  })
})

describe('step 1: social dancer or competitor', () => {
  it('social by default; a competitor must pick a WSDC level to go on', async () => {
    const user = userEvent.setup()
    const { router } = renderApp('/start', createFakeClient({ newUser: true }))
    await screen.findByTestId('screen-start-dancer')
    expect(screen.getByRole('button', { name: 'Social dancer' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('group', { name: 'My level' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Competitor' }))
    const levels = screen.getByRole('group', { name: 'My level' })
    expect(within(levels).getAllByRole('button').map((b) => b.textContent)).toEqual(['Newcomer', 'Novice', 'Intermediate', 'Advanced', 'All-Star', 'Champion'])
    const next = screen.getByRole('button', { name: 'Pick your level' })
    expect((next as HTMLButtonElement).disabled).toBe(true)
    await user.click(within(levels).getByRole('button', { name: 'Intermediate' }))
    expect(readDraft().level).toBe('intermediate')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/start/drills'))
  })

  it('the level is saved on the profile', async () => {
    const c = createFakeClient({ newUser: true })
    await finishOnboarding(c, { ...DEFAULT_DRAFT, name: 'Sam Rivera', competitor: true, level: 'novice', starter: [] }, { random: () => 0.1 })
    expect((await c.me())?.level).toBe('novice')
  })
})
