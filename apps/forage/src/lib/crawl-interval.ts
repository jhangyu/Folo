export const MIN_INTERVAL = 15 // minutes — hard floor for any crawl frequency
export const MAX_INTERVAL = 1440 // minutes — cap for adaptive/median-derived intervals
export const BOOTSTRAP_INTERVAL = 60 // minutes — cold-start only: no median AND no TTL yet
export const TTL_SANITY_CAP = 10080 // minutes (7 days) — guard against absurd publisher TTLs
export const ALLOWED_INTERVALS = [15, 30, 60, 120, 360, 720, 1440] as const

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/**
 * Per-feed effective interval cascade (first available signal wins):
 *   1. User explicit setting  — MIN(refresh_interval_minutes) across the feed's subscribers
 *   2. Median publish interval / 2 — the feed's observed natural rhythm
 *      (RSS <ttl> still acts as a publisher-requested floor on this value)
 *   3. RSS <ttl>              — publisher's declared refresh interval
 *   4. BOOTSTRAP_INTERVAL     — cold-start fallback, refined on subsequent crawls
 *
 * There is NO global default interval. Every feed's fallback is derived from
 * its own signals; BOOTSTRAP_INTERVAL is only reachable for feeds with neither
 * publish history nor a declared TTL, and only until the first median exists.
 */
export function computeEffectiveInterval(opts: {
  userMinInterval: number | null // MIN(refresh_interval_minutes) over feed's subscribers
  medianMinutes: number | null // feeds.median_publish_interval_minutes
  ttl: number | null // feeds.ttl (minutes, RSS only; Atom => null)
}): number {
  // 1. Explicit user setting wins outright (values already restricted to ALLOWED_INTERVALS at API layer)
  if (opts.userMinInterval != null) {
    return clamp(opts.userMinInterval, MIN_INTERVAL, MAX_INTERVAL)
  }

  const ttl = opts.ttl != null ? Math.min(opts.ttl, TTL_SANITY_CAP) : null

  // 2. Adaptive: half the median publish interval, TTL respected as publisher floor.
  //    May exceed MAX_INTERVAL only when the publisher's TTL demands it.
  if (opts.medianMinutes != null) {
    const adaptive = clamp(Math.round(opts.medianMinutes / 2), MIN_INTERVAL, MAX_INTERVAL)
    return Math.max(adaptive, ttl ?? 0)
  }

  // 3. Publisher-declared TTL as the feed's own default
  if (ttl != null) {
    return Math.max(ttl, MIN_INTERVAL)
  }

  // 4. Cold-start bootstrap — conservative, self-corrects on the next crawl with entries
  return BOOTSTRAP_INTERVAL
}

/**
 * Add +/- 20% random jitter to an interval (minutes).
 * Returns the jittered interval, never below MIN_INTERVAL.
 */
export function addJitter(intervalMinutes: number): number {
  const jitterRange = intervalMinutes * 0.2
  const offset = (Math.random() * 2 - 1) * jitterRange // uniform [-20%, +20%]
  return Math.max(Math.round(intervalMinutes + offset), MIN_INTERVAL)
}
