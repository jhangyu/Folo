export const MANUAL_MIN_INTERVAL = 15 // minutes — floor for user-explicit setting
export const AUTO_MIN_INTERVAL = 30 // minutes — floor for auto-computed intervals
export const AUTO_MAX_INTERVAL = 11520 // minutes (8 days) — cap for adaptive/median-derived
export const MANUAL_MAX_INTERVAL = 20160 // minutes (14 days) — cap for user-explicit setting
export const BOOTSTRAP_INTERVAL = 60 // minutes — cold-start only: no median AND no TTL yet
export const TTL_SANITY_CAP = 10080 // minutes (7 days) — guard against absurd publisher TTLs
export const ALLOWED_INTERVALS = [
  15, 30, 60, 120, 240, 360, 480, 720, 1440, 2880, 4320, 7200, 11520, 20160,
] as const

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)

/**
 * Per-feed effective interval cascade (first available signal wins):
 *   1. User explicit setting  — MIN(refresh_interval_minutes) across the feed's subscribers
 *      Clamped to [MANUAL_MIN_INTERVAL, MANUAL_MAX_INTERVAL].
 *   2. Median publish interval / 2 — the feed's observed natural rhythm
 *      (RSS <ttl> still acts as a publisher-requested floor on this value)
 *      Clamped to [AUTO_MIN_INTERVAL, AUTO_MAX_INTERVAL].
 *   3. RSS <ttl>              — publisher's declared refresh interval
 *   4. BOOTSTRAP_INTERVAL     — cold-start fallback, refined on subsequent crawls
 */
export function computeEffectiveInterval(opts: {
  userMinInterval: number | null
  medianMinutes: number | null
  ttl: number | null
}): number {
  if (opts.userMinInterval != null) {
    return clamp(opts.userMinInterval, MANUAL_MIN_INTERVAL, MANUAL_MAX_INTERVAL)
  }

  const ttl = opts.ttl != null ? Math.min(opts.ttl, TTL_SANITY_CAP) : null

  if (opts.medianMinutes != null) {
    const adaptive = clamp(Math.round(opts.medianMinutes / 2), AUTO_MIN_INTERVAL, AUTO_MAX_INTERVAL)
    return Math.max(adaptive, ttl ?? 0)
  }

  if (ttl != null) {
    return Math.max(ttl, AUTO_MIN_INTERVAL)
  }

  return BOOTSTRAP_INTERVAL
}

/**
 * Add +/- 20% random jitter to an interval (minutes).
 * Returns the jittered interval, never below AUTO_MIN_INTERVAL.
 */
export function addJitter(intervalMinutes: number): number {
  const jitterRange = intervalMinutes * 0.2
  const offset = (Math.random() * 2 - 1) * jitterRange
  return Math.max(Math.round(intervalMinutes + offset), AUTO_MIN_INTERVAL)
}
