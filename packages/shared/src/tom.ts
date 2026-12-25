// Tom: everyone's first friend. A normal dancer whose studio holds one thing,
// a drill for meeting people. POST /me/first-friend writes him (once, on a project
// that doesn't have him yet) and makes the friendship, so no one starts alone.
import type { ItemDoc, UserDoc } from './types.ts'

export const TOM_UID = 'u_tom'
export const TOM_HANDLE = 'tom'
export const TOM_ITEM = 'it_tom_myspace'
export const TOM_AT = '2026-12-01T12:00:00.000Z'

export function tomUser(): UserDoc {
  return {
    handle: TOM_HANDLE,
    displayName: 'Tom',
    role: 'both',
    sprite: { skin: '#f1c27d', hair: '#2a1a10', hairLong: false, top: '#f5f0e6', bottom: '#26324f', shoes: '#1d1d22' },
    catchphrase: 'Thanks for the add!',
    studio: { room: 'den' },
    homeScene: 'dc',
    move: 'floss',
    createdAt: TOM_AT,
  }
}

export function tomItem(): ItemDoc {
  return {
    owner: { kind: 'user', id: TOM_UID },
    type: 'drill',
    title: 'Ask someone new to dance',
    text: 'Thanks for the add! Tonight, find someone you haven’t danced with and ask them for one song.',
    durationSec: 60,
    tags: [],
    inStudio: true,
    visibility: 'public',
    createdAt: TOM_AT,
  }
}
