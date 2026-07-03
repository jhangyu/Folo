import { afterEach, describe, expect, it, vi } from "vitest"

import {
  addJitter,
  BOOTSTRAP_INTERVAL,
  computeEffectiveInterval,
  MAX_INTERVAL,
  MIN_INTERVAL,
  TTL_SANITY_CAP,
} from "../src/lib/crawl-interval"

describe("computeEffectiveInterval", () => {
  // --- Cascade level 1: user explicit setting ---
  describe("level 1 — user explicit setting", () => {
    it("returns user setting when all signals present", () => {
      expect(computeEffectiveInterval({ userMinInterval: 30, medianMinutes: 120, ttl: 60 })).toBe(
        30,
      )
    })

    it("clamps user setting to MIN_INTERVAL", () => {
      expect(computeEffectiveInterval({ userMinInterval: 5, medianMinutes: null, ttl: null })).toBe(
        MIN_INTERVAL,
      )
    })

    it("clamps user setting to MAX_INTERVAL", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: 5000, medianMinutes: null, ttl: null }),
      ).toBe(MAX_INTERVAL)
    })

    it("user setting is NOT floored by TTL", () => {
      // User chose 15 min but TTL says 60 — user wins
      expect(computeEffectiveInterval({ userMinInterval: 15, medianMinutes: null, ttl: 60 })).toBe(
        15,
      )
    })
  })

  // --- Cascade level 2: median-derived adaptive ---
  describe("level 2 — median / 2 adaptive", () => {
    it("returns median/2 rounded", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 120, ttl: null }),
      ).toBe(60)
    })

    it("clamps median/2 to MIN_INTERVAL", () => {
      // median=10 → adaptive=5 → clamped to 15
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 10, ttl: null }),
      ).toBe(MIN_INTERVAL)
    })

    it("clamps median/2 to MAX_INTERVAL", () => {
      // median=10000 → adaptive=5000 → clamped to 1440
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 10000, ttl: null }),
      ).toBe(MAX_INTERVAL)
    })

    it("TTL floors the median-derived value", () => {
      // median=60 → adaptive=30; TTL=120 → max(30,120) = 120
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: 60, ttl: 120 })).toBe(
        120,
      )
    })

    it("TTL does not floor when adaptive already exceeds it", () => {
      // median=500 → adaptive=250; TTL=30 → max(250,30) = 250
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: 500, ttl: 30 })).toBe(
        250,
      )
    })

    it("rounds median/2 correctly for odd values", () => {
      // median=61 → 30.5 → rounds to 31
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 61, ttl: null }),
      ).toBe(31)
    })
  })

  // --- Cascade level 3: TTL standalone ---
  describe("level 3 — TTL as standalone default", () => {
    it("returns TTL when no user or median", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 60 }),
      ).toBe(60)
    })

    it("floors TTL at MIN_INTERVAL", () => {
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 5 })).toBe(
        MIN_INTERVAL,
      )
    })

    it("caps TTL at TTL_SANITY_CAP (7 days)", () => {
      // TTL=20000 → capped to 10080
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 20000 }),
      ).toBe(TTL_SANITY_CAP)
    })

    it("TTL exactly at sanity cap passes through", () => {
      expect(
        computeEffectiveInterval({
          userMinInterval: null,
          medianMinutes: null,
          ttl: TTL_SANITY_CAP,
        }),
      ).toBe(TTL_SANITY_CAP)
    })
  })

  // --- Cascade level 4: bootstrap ---
  describe("level 4 — bootstrap fallback", () => {
    it("returns BOOTSTRAP_INTERVAL when no signals", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: null }),
      ).toBe(BOOTSTRAP_INTERVAL)
    })
  })

  // --- Null handling ---
  describe("null handling", () => {
    it("treats undefined-like values via null", () => {
      // All nulls → bootstrap
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: null }),
      ).toBe(BOOTSTRAP_INTERVAL)
    })

    it("skips null user, uses median", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 200, ttl: null }),
      ).toBe(100)
    })

    it("skips null user and null median, uses ttl", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 90 }),
      ).toBe(90)
    })
  })
})

describe("addJitter", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("returns value within ±20% bounds", () => {
    const interval = 100
    // Run multiple times to check statistical bounds
    for (let i = 0; i < 200; i++) {
      const result = addJitter(interval)
      expect(result).toBeGreaterThanOrEqual(80) // 100 - 20%
      expect(result).toBeLessThanOrEqual(120) // 100 + 20%
    }
  })

  it("never returns below MIN_INTERVAL", () => {
    // Even with -20% jitter, MIN_INTERVAL is the floor
    for (let i = 0; i < 200; i++) {
      const result = addJitter(MIN_INTERVAL)
      expect(result).toBeGreaterThanOrEqual(MIN_INTERVAL)
    }
  })

  it("never returns below MIN_INTERVAL for small intervals", () => {
    // interval=16 → jitter range is ±3.2 → min would be ~13 without floor
    for (let i = 0; i < 200; i++) {
      const result = addJitter(16)
      expect(result).toBeGreaterThanOrEqual(MIN_INTERVAL)
    }
  })

  it("returns exact value when Math.random() returns 0.5 (zero offset)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5)
    // offset = (0.5 * 2 - 1) * (100 * 0.2) = 0 * 20 = 0
    expect(addJitter(100)).toBe(100)
  })

  it("returns max jitter when Math.random() returns ~1", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9999)
    // offset ≈ (0.9999*2 - 1) * 20 ≈ 0.9998 * 20 ≈ 19.996
    expect(addJitter(100)).toBe(120)
  })

  it("returns min jitter when Math.random() returns ~0", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.0001)
    // offset ≈ (0.0001*2 - 1) * 20 ≈ -0.9998 * 20 ≈ -19.996
    expect(addJitter(100)).toBe(80)
  })

  it("rounds the result to integer", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.3)
    const result = addJitter(100)
    expect(Number.isInteger(result)).toBe(true)
  })

  it("handles large intervals", () => {
    const result = addJitter(MAX_INTERVAL)
    expect(result).toBeGreaterThanOrEqual(Math.round(MAX_INTERVAL * 0.8))
    expect(result).toBeLessThanOrEqual(Math.round(MAX_INTERVAL * 1.2))
  })
})
