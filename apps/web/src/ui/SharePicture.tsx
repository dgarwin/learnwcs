import { useState } from 'react'

/**
 * The picture that Share and Save image send, exactly as the og service draws
 * it (the same renderer as every other share picture). When it can't load
 * (offline, or no og service in dev) it says so; it never draws a look-alike.
 */
export function SharePicture({ image, alt }: { image: string | null; alt: string }) {
  const [broken, setBroken] = useState<string | null>(null)
  return (
    <figure className="share-pic" data-testid="share-preview">
      {image && broken !== image ? (
        <img src={image} width={280} height={498} className="share-pic-img" alt={alt} onError={() => setBroken(image)} data-testid="share-image" />
      ) : (
        <div className="share-pic-wait" data-testid="share-picture-wait">
          <span className="muted">{image ? 'The picture didn’t load. Share still sends your link.' : 'Getting your picture ready…'}</span>
        </div>
      )}
    </figure>
  )
}
