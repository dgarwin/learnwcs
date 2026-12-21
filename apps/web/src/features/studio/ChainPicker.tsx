import { useId } from 'react'
import { CHAIN_COLORS } from '../../pixel/sprite.ts'
import { CHAIN_LABEL, MAX_CHAINS } from './look.ts'

export type Chain = keyof typeof CHAIN_LABEL

// A pixel necklace: links down each side to a pendant, shaded light and dark in turn so it reads as links.
const LEFT: [number, number][] = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [3, 7], [4, 7], [5, 8]]
const LINKS: [number, number][] = [...LEFT, [6, 8], ...[...LEFT].reverse().map(([x, y]): [number, number] => [12 - x, y])]
const PENDANT: [number, number][] = [[6, 9], [5, 10], [7, 10], [6, 11]]
const SHADE: Record<Chain | 'off', [string, string]> = {
  gold: [CHAIN_COLORS.gold, '#a77c00'],
  silver: [CHAIN_COLORS.silver, '#8c93a1'],
  off: ['#5a5866', '#3d3c47'],
}

function Necklace({ chain }: { chain: Chain | 'off' }) {
  const [light, dark] = SHADE[chain]
  return (
    <svg viewBox="0 0 13 12" width="100%" height="100%" shapeRendering="crispEdges" aria-hidden="true">
      {LINKS.map(([x, y], i) => (
        <rect key={i} x={x} y={y} width={1} height={1} fill={i % 2 ? dark : light} />
      ))}
      {PENDANT.map(([x, y], i) => (
        <rect key={`p${i}`} x={x} y={y} width={1} height={1} fill={i === 0 || i === 3 ? dark : light} />
      ))}
    </svg>
  )
}

const NEXT: Record<Chain | 'off', Chain | 'off'> = { off: 'gold', gold: 'silver', silver: 'off' }

/**
 * Chains round your dancer's neck: two slots, each tap goes off → gold →
 * silver → off. A slot opens once the one before it has a chain, so the
 * chains stay in order, top one first. Used by the character maker and the studio editor.
 */
export function ChainPicker({ chains, onChange }: { chains: readonly Chain[]; onChange: (next: Chain[]) => void }) {
  const id = useId()
  // Older looks may list more chains than are worn: only the first ones count.
  chains = chains.slice(0, MAX_CHAINS)
  const slots: (Chain | 'off')[] = Array.from({ length: MAX_CHAINS }, (_, i) => (i < chains.length ? chains[i] : 'off'))
  const tap = (i: number) => {
    const next = NEXT[slots[i]]
    if (next === 'off') onChange(chains.filter((_, j) => j !== i))
    else onChange(i < chains.length ? chains.map((c, j) => (j === i ? next : c)) : [...chains, next])
  }
  return (
    <div className="chain-picker" role="group" aria-labelledby={id} data-testid="chain-picker">
      <span id={id} className="onb-group-label">Chains</span>
      <span className="chain-row" data-choice="Chains">
        {slots.map((c, i) => (
          <button
            key={i}
            type="button"
            className="chain-slot"
            data-chain={c}
            disabled={i > chains.length}
            aria-label={`Chain ${i + 1}: ${c === 'off' ? 'none' : CHAIN_LABEL[c].toLowerCase()}`}
            onClick={() => tap(i)}
            data-testid={`chain-${i + 1}`}
          >
            <Necklace chain={c} />
          </button>
        ))}
      </span>
    </div>
  )
}
