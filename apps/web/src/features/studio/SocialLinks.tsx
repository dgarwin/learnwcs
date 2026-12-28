import { linkLabel } from './socials.ts'

/** A dancer's social media, as buttons that open in a new tab. */
export function SocialLinks({ links, name }: { links?: readonly string[]; name: string }) {
  if (!links?.length) return null
  return (
    <ul className="studio-links" aria-label={`${name} elsewhere`} data-testid="studio-links">
      {links.map((l) => (
        <li key={l}>
          <a className="chip studio-link" href={l} target="_blank" rel="noopener noreferrer nofollow ugc">
            {linkLabel(l)} <span aria-hidden="true">↗</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
