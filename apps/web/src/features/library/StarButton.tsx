import { useStarInLibrary } from '../../data/hooks.ts'
import { Icon } from '../../pixel/icons.tsx'

/** Star it to list it first, in the library and on Practice. */
export function StarButton({ id, title, on }: { id: string; title: string; on: boolean }) {
  const star = useStarInLibrary()
  return (
    <button
      type="button"
      className={on ? 'btn lib-star is-on' : 'btn lib-star'}
      aria-pressed={on}
      aria-label={`Star ${title}`}
      onClick={() => star.mutate({ id, starred: !on })}
      data-testid={`star-${id}`}
    >
      <Icon name="star" size={24} color={on ? '#ffc94a' : '#6b6b78'} />
    </button>
  )
}
