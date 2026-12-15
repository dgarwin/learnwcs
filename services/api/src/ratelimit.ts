// A token bucket per caller, in memory. Each Cloud Run instance keeps its own
// buckets, so the real limit is per instance: good enough to stop a runaway
// client, not a billing guarantee. Full buckets are dropped to bound memory.
import type { RateLimit } from './deps.ts'

interface Bucket {
  tokens: number
  at: number
}

export class RateLimiter {
  private readonly buckets = new Map<string, Bucket>()
  private readonly limit: RateLimit
  private readonly clock: () => number
  constructor(limit: RateLimit, clock: () => number = Date.now) {
    this.limit = limit
    this.clock = clock
  }

  /** Takes one token for `key`. Returns 0 if allowed, else the seconds until a token is back. */
  take(key: string): number {
    const now = this.clock()
    const { capacity, refillPerSec } = this.limit
    const b = this.buckets.get(key) ?? { tokens: capacity, at: now }
    b.tokens = Math.min(capacity, b.tokens + ((now - b.at) / 1000) * refillPerSec)
    b.at = now
    if (b.tokens < 1) {
      this.buckets.set(key, b)
      return Math.ceil((1 - b.tokens) / refillPerSec)
    }
    b.tokens -= 1
    this.buckets.set(key, b)
    if (this.buckets.size > 10_000) this.sweep(now)
    return 0
  }

  get size() {
    return this.buckets.size
  }

  /** Drops buckets that have refilled completely: they behave exactly like new ones. */
  sweep(now = this.clock()) {
    const { capacity, refillPerSec } = this.limit
    for (const [k, b] of this.buckets) {
      if (b.tokens + ((now - b.at) / 1000) * refillPerSec >= capacity) this.buckets.delete(k)
    }
  }
}
