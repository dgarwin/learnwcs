// Standard geohash encoding. "Share my studio nearby" stores only a 6-character
// cell (about 1.2 km by 0.6 km), never coordinates.
const B32 = '0123456789bcdefghjkmnpqrstuvwxyz'

export function encode(lat: number, lng: number, precision = 6): string {
  let la0 = -90, la1 = 90, lo0 = -180, lo1 = 180
  let out = ''
  let bit = 0
  let ch = 0
  let even = true
  while (out.length < precision) {
    if (even) {
      const mid = (lo0 + lo1) / 2
      if (lng >= mid) { ch = (ch << 1) | 1; lo0 = mid } else { ch <<= 1; lo1 = mid }
    } else {
      const mid = (la0 + la1) / 2
      if (lat >= mid) { ch = (ch << 1) | 1; la0 = mid } else { ch <<= 1; la1 = mid }
    }
    even = !even
    if (++bit === 5) { out += B32[ch]; bit = 0; ch = 0 }
  }
  return out
}
