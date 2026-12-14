// Content hashes and a small LRU of rendered PNGs. An image's ETag is the
// hash of everything it is drawn from (its view, its size and the layout
// version), so the same data always gives the same tag and the same bytes.
import { createHash } from 'node:crypto'

/** Bump when a layout changes, so caches and ETags move on. */
export const LAYOUT_VERSION = 'og-1'

export function contentHash(input: unknown): string {
  return createHash('sha256').update(LAYOUT_VERSION).update(JSON.stringify(input)).digest('base64url').slice(0, 27)
}

export class Lru<V> {
  private map = new Map<string, V>()
  private readonly max: number
  constructor(max: number) {
    this.max = max
  }
  get(key: string): V | undefined {
    const v = this.map.get(key)
    if (v !== undefined) {
      this.map.delete(key)
      this.map.set(key, v)
    }
    return v
  }
  set(key: string, v: V) {
    this.map.delete(key)
    this.map.set(key, v)
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string)
  }
  get size() {
    return this.map.size
  }
}

/** Renders once per key: concurrent requests for the same picture share one render. */
export class RenderCache {
  private lru: Lru<Buffer>
  private inflight = new Map<string, Promise<Buffer>>()
  renders = 0
  constructor(max = 64) {
    this.lru = new Lru(max)
  }
  async get(key: string, render: () => Promise<Buffer>): Promise<{ png: Buffer; hit: boolean }> {
    const hit = this.lru.get(key)
    if (hit) return { png: hit, hit: true }
    let p = this.inflight.get(key)
    if (!p) {
      this.renders++
      p = render().finally(() => this.inflight.delete(key))
      this.inflight.set(key, p)
    }
    const png = await p
    this.lru.set(key, png)
    return { png, hit: false }
  }
}
