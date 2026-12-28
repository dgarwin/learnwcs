import type { ReactNode } from 'react'
import { useMe } from '../data/hooks.ts'
import { AppMenu } from './AppMenu.tsx'
import { BackLink } from './BackLink.tsx'
import { Icon } from './icons.tsx'

export interface ScreenHeadProps {
  /** The page's h1. Leave it out when the page has its own h1 further down. */
  title?: ReactNode
  /** Keep the h1 for screen readers only. */
  hideTitle?: boolean
  titleClassName?: string
  titleId?: string
  /**
   * The 44×44 back arrow. A path: back to the page you came from, or to this
   * path when there is none. A function: a button that runs it.
   */
  back?: string | (() => void)
  /** Shown at the right. */
  action?: ReactNode
  /** Extra class on the row, for a page that lays it out its own way. */
  className?: string
  /** Shown after the title: tabs, a progress bar. */
  children?: ReactNode
}

/**
 * The one header every page uses: the W menu at the top left (once you have
 * a dancer), the back arrow, the title and an action on the right.
 */
export function ScreenHead({ title, hideTitle, titleClassName, titleId, back, action, className, children }: ScreenHeadProps) {
  const signedIn = !!useMe().data
  const visibleTitle = title !== undefined && !hideTitle
  if (!signedIn && !back && !action && !children && !visibleTitle) return title === undefined ? null : <h1 id={titleId} className="sr-only">{title}</h1>
  return (
    <div className={className ? `screen-head ${className}` : 'screen-head'}>
      <AppMenu />
      {typeof back === 'string' && (
        <BackLink fallback={back}>
          <Icon name="back" size={20} />
        </BackLink>
      )}
      {typeof back === 'function' && (
        <button type="button" className="back" aria-label="Back" onClick={back}>
          <Icon name="back" size={20} />
        </button>
      )}
      {title !== undefined && (
        <h1 id={titleId} className={hideTitle ? 'sr-only' : ['grow', titleClassName].filter(Boolean).join(' ')}>{title}</h1>
      )}
      {children}
      {action}
    </div>
  )
}
