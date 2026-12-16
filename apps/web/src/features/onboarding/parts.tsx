import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../pixel/icons.tsx'
import { MAX_CHOICES, PROGRESS_STEPS } from './steps.ts'

/** The top of steps 1–6: back, a six-part progress bar, "n of 6". */
export function StepHead({ step, back }: { step: number; back?: string | (() => void) }) {
  return (
    <div className="onb-head">
      {typeof back === 'string' ? (
        <Link to={back} className="back" aria-label="Back"><Icon name="back" size={20} /></Link>
      ) : back ? (
        <button type="button" className="back" aria-label="Back" onClick={back}><Icon name="back" size={20} /></button>
      ) : (
        <span style={{ width: 'var(--tap)' }} aria-hidden="true" />
      )}
      <div className="onb-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={PROGRESS_STEPS} aria-valuenow={step}>
        {Array.from({ length: PROGRESS_STEPS }, (_, i) => <span key={i} data-done={i < step} />)}
      </div>
      <span className="onb-count" aria-hidden="true">{step} of {PROGRESS_STEPS}</span>
    </div>
  )
}

export interface Choice<T extends string | number | boolean> {
  value: T
  label: string
  /** A colour swatch instead of a text button. */
  color?: string
}

/**
 * One choice: a labelled group of at most six pressable options. The group
 * is marked `data-choice` so tests can count the options a step offers.
 */
export function ChoiceGroup<T extends string | number | boolean>({
  label, choices, value, onChange, kind = 'chip', aside, className,
}: {
  label: string
  choices: readonly Choice<T>[]
  value: T
  onChange: (v: T) => void
  kind?: 'chip' | 'swatch' | 'role'
  aside?: ReactNode
  className?: string
}) {
  if (choices.length > MAX_CHOICES) throw new Error(`"${label}" offers ${choices.length} choices; at most ${MAX_CHOICES}`)
  const id = `choice-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div className="onb-group">
      <div className="onb-group-row">
        <span className="onb-group-label" id={id}>{label}</span>
        {aside}
      </div>
      <div className={className ?? (kind === 'swatch' ? 'onb-swatches' : kind === 'role' ? 'onb-roles' : 'onb-seg')} role="group" aria-labelledby={id} data-choice={label}>
        {choices.map((c) => (
          <button
            key={String(c.value)}
            type="button"
            className={kind === 'swatch' ? 'onb-swatch' : 'chip'}
            aria-pressed={c.value === value}
            aria-label={kind === 'swatch' ? c.label : undefined}
            style={c.color ? { background: c.color } : undefined}
            onClick={() => onChange(c.value)}
          >
            {kind === 'swatch' ? null : c.label}
          </button>
        ))}
      </div>
    </div>
  )
}
