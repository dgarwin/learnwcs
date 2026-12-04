// Top-down view of the slot with a leader and a follower, looping through one
// pattern. Shown above "Name that pattern" questions.
import { useRef } from 'react'
import { PATTERN_NAMES } from '../content/curriculum'
import type { PatternId } from '../content/types'
import { seg, useFrame } from '../components/hooks'

interface Pose {
  lx: number
  ly: number
  h: number // leader heading in degrees, 0 = facing up the screen
  fx: number
  fy: number
  spin: number
  high: boolean
}

/** Where everyone is at beat `t` (0..6) of a pattern. Units: half a slot length. */
function pose(p: PatternId, t: number): Pose {
  t = Math.max(0, Math.min(6, t))
  const under = p === 'RSU' || p === 'LSU'
  const high = under && t > 0.3 && t < 4.8
  if (p === 'SP') {
    return {
      lx: 0,
      ly: 0.1 * seg(t, 0, 1) - 0.1 * seg(t, 2.6, 3.8),
      h: 0,
      fx: 0,
      fy: -1 + 0.6 * seg(t, 0, 2) + 0.07 * seg(t, 2, 2.8) - 0.67 * seg(t, 2.9, 4.8),
      spin: 0,
      high,
    }
  }
  // Passes: the leader leaves the slot on one side, the follower keeps travelling straight through.
  const s = p === 'LSP' || p === 'LSU' ? 1 : -1
  return {
    lx: s * 0.36 * (seg(t, 0, 1.2) - seg(t, 3.4, 4.8)),
    ly: 0,
    h: -s * 180 * seg(t, 2, 4.6),
    fx: 0,
    fy: -1 + 0.62 * seg(t, 0, 2) + 1.0 * seg(t, 2, 4) + 0.38 * seg(t, 4, 5.4),
    spin: under ? s * 360 * seg(t, 1.9, 4.2) : 0,
    high,
  }
}

function Floor({ p, t, ego, you }: { p: PatternId; t: number; ego: boolean; you: 'leader' | 'follower' | null }) {
  const s = pose(p, t)
  // In ego view the camera rides on the leader, who always faces up the screen.
  const a = ego ? (-s.h * Math.PI) / 180 : 0
  const rx = s.fx - (ego ? s.lx : 0)
  const ry = s.fy - (ego ? s.ly : 0)
  const F = { x: rx * Math.cos(a) - ry * Math.sin(a), y: rx * Math.sin(a) + ry * Math.cos(a) }
  const L = ego ? { x: 0, y: 0 } : { x: s.lx, y: s.ly }
  const lead = ego ? 0 : s.h
  const face = (Math.atan2(L.x - F.x, -(L.y - F.y)) * 180) / Math.PI + s.spin
  return (
    <svg className="floor" viewBox={ego ? '-1 -1.32 2 2' : '-1 -1.3 2 2.6'} role="img" aria-label={`Top-down view of ${PATTERN_NAMES[p] ?? 'a pattern'}`}>
      <g transform={ego ? `rotate(${-s.h}) translate(${-s.lx} ${-s.ly})` : undefined}>
        <rect x={-0.3} y={-3} width={0.6} height={6} className="lane" />
        {Array.from({ length: 21 }, (_, i) => (
          <line key={i} x1={-0.3} x2={0.3} y1={-3 + i * 0.3} y2={-3 + i * 0.3} className="lane-tick" />
        ))}
      </g>
      <line x1={L.x} y1={L.y} x2={F.x} y2={F.y} className={`arm ${s.high ? 'high' : ''}`} />
      <g transform={`translate(${F.x} ${F.y}) rotate(${face})`}>
        <path d="M0 -0.22 L0.09 -0.1 L-0.09 -0.1 Z" className="nose follow" />
        <circle r={0.14} className="tok follow" />
      </g>
      <g transform={`translate(${L.x} ${L.y}) rotate(${lead})`}>
        <path d="M0 -0.22 L0.09 -0.1 L-0.09 -0.1 Z" className="nose lead" />
        <circle r={0.14} className="tok lead" />
      </g>
      <text x={L.x} y={L.y + 0.045} className="tok-label">
        {you === 'leader' ? 'you' : 'L'}
      </text>
      <text x={F.x} y={F.y + 0.045} className="tok-label">
        {you === 'follower' ? 'you' : 'F'}
      </text>
      {s.high && (
        <text x={(L.x + F.x) / 2 + 0.08} y={(L.y + F.y) / 2} className="arm-tag">
          arm high
        </text>
      )}
    </svg>
  )
}

const LOOP_RATE = 1.6 // beats per second

export function PatternLoop({ pattern }: { pattern: PatternId }) {
  const now = useFrame()
  const t0 = useRef(now)
  const t = ((now - t0.current) * LOOP_RATE) % 7.5
  return <Floor p={pattern} t={t} ego={false} you={null} />
}
