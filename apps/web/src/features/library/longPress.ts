// A long press (about half a second, without moving) on a row, or a right
// click. The tap that ends a long press doesn't also open the row.
import { useRef, type MouseEvent, type PointerEvent } from 'react'

const HOLD_MS = 500
const SLOP_PX = 10

export function useLongPress(onLong: () => void) {
  const t = useRef(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const cancel = () => {
    window.clearTimeout(t.current)
    start.current = null
  }
  return {
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      window.clearTimeout(t.current)
      t.current = window.setTimeout(() => {
        fired.current = true
        start.current = null
        navigator.vibrate?.(10)
        onLong()
      }, HOLD_MS)
    },
    onPointerMove(e: PointerEvent) {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > SLOP_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
      if (fired.current) return
      cancel()
      fired.current = true
      onLong()
    },
    onClickCapture(e: MouseEvent) {
      if (!fired.current) return
      fired.current = false
      e.preventDefault()
      e.stopPropagation()
    },
  }
}
