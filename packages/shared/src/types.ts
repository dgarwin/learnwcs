// Types that are not a schema of their own. Every schema in schemas.ts also
// exports a type of the same name (inferred with z.infer), so
// `import type { UserDoc } from '@8bit/shared'` gives the document type.
import type { ApiError } from './schemas.ts'

export type * from './schemas.ts'
export type ApiErrorCode = ApiError['error']['code']

/** A document with its id, as the client sees it. */
export type WithId<T> = T & { id: string }
