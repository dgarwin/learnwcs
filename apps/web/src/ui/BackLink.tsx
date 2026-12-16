import type { MouseEvent, ReactNode } from 'react'
import { Link } from 'react-router'
import { useGoBack } from './back.ts'

/** The back arrow: a real link to the fallback (so it works without script), that goes back when it can. */
export function BackLink({ fallback, className = 'back', label = 'Back', children }: { fallback: string; className?: string; label?: string; children: ReactNode }) {
  const goBack = useGoBack(fallback)
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    goBack()
  }
  return (
    <Link to={fallback} className={className} aria-label={label} onClick={onClick}>
      {children}
    </Link>
  )
}
