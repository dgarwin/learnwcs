// /dev/pixel: a storybook-like sheet of the pixel kit. Every specimen has a
// data-testid so Playwright can snapshot it (e2e/pixel.spec.ts).
import type { Room, SpriteLook } from '@8bit/shared'
import { useEffect, useState, type ReactNode } from 'react'
import { ICON_NAMES } from '../../pixel/iconArt.ts'
import { Icon } from '../../pixel/icons.tsx'
import { Sprite } from '../../pixel/Sprite.tsx'
import { Studio, type StudioItems } from '../../pixel/Studio.tsx'
import { ARMS, FACINGS, LEGS, POSES, walkFrames } from '../../pixel/sprite.ts'
import { ROOMS, type StudioSlot } from '../../pixel/studio.ts'

const SAM: SpriteLook = { hair: '#4a2a17', skin: '#c98b62', top: '#3fd6c4', bottom: '#26324f', shoes: '#f5f0e6', hairLong: true }
const LOOKS: [string, SpriteLook][] = [
  ['sam', SAM],
  ['maya', { hair: '#1d130e', skin: '#9a6440', top: '#3fd6c4', bottom: '#26324f', shoes: '#f5f0e6', hairLong: true }],
  ['leo', { hair: '#b5452b', skin: '#e0a878', top: '#5fbf6a', bottom: '#26324f', shoes: '#f5f0e6', hairLong: false }],
  ['priya', { hair: '#d8b25a', skin: '#f1c9a5', top: '#8a7bff', bottom: '#26324f', shoes: '#f5f0e6', hairLong: true }],
  ['omar', { hair: '#8b8fa3', skin: '#6e4428', top: '#ff7a66', bottom: '#26324f', shoes: '#f5f0e6', hairLong: false }],
]
const ITEMS: StudioItems = {
  video: { title: 'Sugar push basics' },
  song: { title: 'Stay (slow WCS)' },
  note: { title: 'Anchor, then stretch' },
  drill: { title: 'Triple-step ladder' },
}

function Specimen({ id, caption, children }: { id: string; caption: string; children: ReactNode }) {
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
      <div data-testid={id} style={{ display: 'inline-block', lineHeight: 0 }}>{children}</div>
      <figcaption style={{ font: '400 12px/16px var(--font-body)', color: 'var(--muted)' }}>{caption}</figcaption>
    </figure>
  )
}

// Fixed column widths: caption text never nudges a specimen onto a fractional pixel.
const grid = (col: number) => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${col}px)`, gap: 16 }) as const

function WalkCycle() {
  const frames = walkFrames(SAM)
  const [i, setI] = useState(0)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI((n) => (n + 1) % frames.length), 180)
    return () => clearInterval(t)
  }, [frames.length])
  const f = frames[i]
  return <Sprite {...f} size={4} style={{ transform: `translateY(${f.dy * 4}px)` }} aria-label="Walking dancer" />
}

export function DevPixel() {
  const [tapped, setTapped] = useState<StudioSlot | null>(null)
  return (
    // Whole-pixel line heights keep every specimen on an integer CSS position, so snapshots stay crisp.
    <main className="screen dev-pixel" data-testid="screen-dev-pixel" style={{ lineHeight: '20px' }}>
      <style>{'.dev-pixel h1{line-height:36px}.dev-pixel h2{line-height:28px;margin-top:12px}'}</style>
      <h1>Pixel kit</h1>
      <p className="muted">Ports of the canvas components Sprite and Studio, at integer scales.</p>

      <h2>Sprite: facing × pose × arms × legs</h2>
      <div style={grid(160)}>
        {FACINGS.flatMap((facing) =>
          POSES.flatMap((pose) =>
            ARMS.flatMap((arms) =>
              LEGS.map((legs) => {
                const id = `sprite-${facing}-${pose}-${arms}-${legs}`
                return (
                  <Specimen key={id} id={id} caption={`${facing} ${pose} ${arms} ${legs}`}>
                    <Sprite facing={facing} pose={pose} arms={arms} legs={legs} size={4} aria-label={`Dancer, ${facing}, ${pose}`} />
                  </Specimen>
                )
              }),
            ),
          ),
        )}
      </div>

      <h2>Sprite: looks, long hair, flip, scales</h2>
      <div style={grid(120)}>
        {LOOKS.map(([name, look], i) => (
          <Specimen key={name} id={`sprite-look-${name}`} caption={`${name}${i % 2 ? ' flipped' : ''}`}>
            <Sprite look={look} pose={i % 3 === 0 ? 'dance' : 'stand'} flip={i % 2 === 1} size={3} aria-label={name} />
          </Specimen>
        ))}
        {[1, 2, 3, 4, 5].map((s) => (
          <Specimen key={s} id={`sprite-scale-${s}`} caption={`scale ${s}`}>
            <Sprite look={SAM} pose="dance" size={s} />
          </Specimen>
        ))}
      </div>

      <h2>Walk cycle</h2>
      <div style={grid(120)}>
        {walkFrames(SAM).map((f, i) => (
          <Specimen key={i} id={`walk-frame-${i}`} caption={`frame ${i} (dy ${f.dy})`}>
            <Sprite {...f} size={4} style={{ transform: `translateY(${f.dy * 4}px)` }} />
          </Specimen>
        ))}
        <Specimen id="walk-animated" caption="animated">
          <WalkCycle />
        </Specimen>
      </div>

      <h2>Studio: rooms, items on and off</h2>
      <div style={grid(480)}>
        {ROOMS.flatMap((room: Room) =>
          [true, false].map((on) => {
            const id = `studio-${room}-${on ? 'on' : 'off'}`
            return (
              <Specimen key={id} id={id} caption={`${room}, items ${on ? 'on' : 'off'}`}>
                <Studio room={room} items={on ? ITEMS : {}} scale={2} onItemTap={setTapped} aria-label={`${room} studio`} />
              </Specimen>
            )
          }),
        )}
        <Specimen id="studio-den-owner" caption="den with its owner">
          <Studio room="den" items={{ video: ITEMS.video, song: ITEMS.song }} look={SAM} scale={2} onItemTap={setTapped} aria-label="Sam’s studio" />
        </Specimen>
      </div>
      <p data-testid="studio-tapped" aria-live="polite">{tapped ? `Tapped: ${tapped}` : 'Tap or press Enter on an item.'}</p>

      <h2>Icons</h2>
      <div style={grid(80)}>
        {ICON_NAMES.map((name) => (
          <Specimen key={name} id={`icon-${name}`} caption={name}>
            <span style={{ color: 'var(--chalk)' }}><Icon name={name} size={32} /></span>
          </Specimen>
        ))}
      </div>
    </main>
  )
}
