import { useId } from 'react'
import type { DiscoverNeed } from '@8bit/shared'
import { PUBLIC_HINT, needsLine } from './publicity.ts'
import '../studio/studio.css'

/** "Make public": the one switch for who sees a drill or a collection. On is anyone; off is only you. */
export function PublicSwitch({ on, onChange, disabled, testid = 'make-public', error }: {
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  testid?: string
  error?: string | null
}) {
  const id = useId()
  return (
    <div className="add-switch-row" data-testid={`${testid}-row`}>
      <span className="stack" style={{ gap: 0 }}>
        <b style={{ fontSize: 15 }} id={id}>Make public</b>
        <span className="muted" style={{ fontSize: 13 }} aria-live="polite" data-testid={`${testid}-hint`}>{error ?? (on ? PUBLIC_HINT.on : PUBLIC_HINT.off)}</span>
      </span>
      <button
        type="button"
        role="switch"
        className="add-switch"
        aria-checked={on}
        aria-labelledby={id}
        disabled={disabled}
        data-testid={testid}
        onClick={() => onChange(!on)}
      />
    </div>
  )
}

/**
 * Under Make public: also list it in Discover, for other dancers to find (off
 * unless you turn it on). On but not ready (`needs`): says what's missing.
 */
export function DiscoverSwitch({ on, onChange, disabled, error, needs = [] }: {
  on: boolean
  onChange: (on: boolean) => void
  disabled?: boolean
  error?: string | null
  needs?: readonly DiscoverNeed[]
}) {
  const id = useId()
  const hint = error ?? (on ? (needs.length ? needsLine(needs) : 'Other dancers can find it in Discover') : 'Only people with the link find it')
  return (
    <div className="add-switch-row" data-testid="show-discover-row">
      <span className="stack" style={{ gap: 0 }}>
        <b style={{ fontSize: 15 }} id={id}>Show in Discover</b>
        <span className="muted" style={{ fontSize: 13 }} aria-live="polite" data-testid="show-discover-hint">{hint}</span>
      </span>
      <button type="button" role="switch" className="add-switch" aria-checked={on} aria-labelledby={id} disabled={disabled} data-testid="show-discover" onClick={() => onChange(!on)} />
    </div>
  )
}
