import { useMemo } from 'react'
import { qrPath } from './qr.ts'

/**
 * A QR code as crisp pixel art (canvas component "QR"): chalk paper, ink
 * modules. The image is named for screen readers by `label`.
 */
export function QrCode({ text, size, label, testid }: { text: string; size: number; label: string; testid?: string }) {
  const { d, size: n } = useMemo(() => qrPath(text), [text])
  return (
    <svg
      className="pixel qr"
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
      data-testid={testid}
    >
      <rect width={n} height={n} fill="#f5f0e6" />
      <path d={d} fill="#111114" />
    </svg>
  )
}
