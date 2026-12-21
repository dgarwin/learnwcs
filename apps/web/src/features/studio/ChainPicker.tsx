import { useId } from 'react'
import { CHAIN_COLORS } from '../../pixel/sprite.ts'
import { CHAIN_LABEL, MAX_CHAINS } from './look.ts'

export type Chain = keyof typeof CHAIN_LABEL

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
            style={c === 'off' ? undefined : { background: CHAIN_COLORS[c] }}
            disabled={i > chains.length}
            aria-label={`Chain ${i + 1}: ${c === 'off' ? 'none' : CHAIN_LABEL[c].toLowerCase()}`}
            onClick={() => tap(i)}
            data-testid={`chain-${i + 1}`}
          />
        ))}
      </span>
    </div>
  )
}
