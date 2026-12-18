// The dance card's link (S8). Sharing it goes through sharePicture(cardRequest)
// in share/index.ts, like every other share screen.
import { profileUrl } from '@8bit/shared'
import { PUBLIC_ORIGIN } from '../../share/index.ts'

/** The link a dance card's QR code holds: profileUrl on the public site. */
export const cardLink = (handle: string) => profileUrl(PUBLIC_ORIGIN, handle)
/** The link as printed on the card, without the scheme. */
export const cardLinkText = (handle: string) => cardLink(handle).replace(/^https?:\/\//, '')
