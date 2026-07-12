import { afterEach, describe, expect, it, vi } from "vitest"

import {
  addJitter,
  AUTO_MAX_INTERVAL,
  AUTO_MIN_INTERVAL,
  BOOTSTRAP_INTERVAL,
  computeEffectiveInterval,
  MANUAL_MAX_INTERVAL,
  MANUAL_MIN_INTERVAL,
  TTL_SANITY_CAP,
} from "../src/lib/crawl-interval"

describe("computeEffectiveInterval", () => {
  describe("level 1 — user explicit setting", () => {
    it("returns user setting when all signals present", () => {
      expect(computeEffectiveInterval({ userMinInterval: 30, medianMinutes: 120, ttl: 60 })).toBe(
        30,
      )
    })

    it("clamps user setting to MANUAL_MIN_INTERVAL", () => {
      expect(computeEffectiveInterval({ userMinInterval: 5, medianMinutes: null, ttl: null })).toBe(
        MANUAL_MIN_INTERVAL,
      )
    })

    it("clamps user setting to MANUAL_MAX_INTERVAL", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: 50000, medianMinutes: null, ttl: null }),
      ).toBe(MANUAL_MAX_INTERVAL)
    })

    it("user setting is NOT floored by TTL", () => {
      expect(computeEffectiveInterval({ userMinInterval: 15, medianMinutes: null, ttl: 60 })).toBe(
        15,
      )
    })
  })

  describe("level 2 — median / 2 adaptive", () => {
    it("returns median/2 rounded", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 120, ttl: null }),
      ).toBe(60)
    })

    it("clamps median/2 to AUTO_MIN_INTERVAL", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 10, ttl: null }),
      ).toBe(AUTO_MIN_INTERVAL)
    })

    it("clamps median/2 to AUTO_MAX_INTERVAL", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 100000, ttl: null }),
      ).toBe(AUTO_MAX_INTERVAL)
    })

    it("TTL floors the median-derived value", () => {
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: 60, ttl: 120 })).toBe(
        120,
      )
    })

    it("TTL does not floor when adaptive already exceeds it", () => {
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: 500, ttl: 30 })).toBe(
        250,
      )
    })

    it("rounds median/2 correctly for odd values", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: 61, ttl: null }),
      ).toBe(31)
    })
  })

  describe("level 3 — TTL as standalone default", () => {
    it("returns TTL when no user or median", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 60 }),
      ).toBe(60)
    })

    it("floors TTL at AUTO_MIN_INTERVAL", () => {
      expect(computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: 5 })).toBe(
        AUTO_MIN_INTERVAL,
      )
    })

    it("caps TTL at TTL_SANITY_CAP (7 days)", () => {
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

  describe("level 4 — bootstrap fallback", () => {
    it("returns BOOTSTRAP_INTERVAL when no signals", () => {
      expect(
        computeEffectiveInterval({ userMinInterval: null, medianMinutes: null, ttl: null }),
      ).toBe(BOOTSTRAP_INTERVAL)
    })
  })

  describe("null handling", () => {
    it("treats undefined-like values via null", () => {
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
    for (let i = 0; i < 200; i++) {
      const result = addJitter(interval)
      expect(result).toBeGreaterThanOrEqual(80)
      expect(result).toBeLessThanOrEqual(120)
    }
  })

  it("never returns below AUTO_MIN_INTERVAL", () => {
    for (let i = 0; i < 200; i++) {
      const result = addJitter(AUTO_MIN_INTERVAL)
      expect(result).toBeGreaterThanOrEqual(AUTO_MIN_INTERVAL)
    }
  })

  it("never returns below AUTO_MIN_INTERVAL for small intervals", () => {
    for (let i = 0; i < 200; i++) {
      const result = addJitter(31)
      expect(result).toBeGreaterThanOrEqual(AUTO_MIN_INTERVAL)
    }
  })

  it("returns exact value when Math.random() returns 0.5 (zero offset)", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5)
    expect(addJitter(100)).toBe(100)
  })

  it("returns max jitter when Math.random() returns ~1", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9999)
    expect(addJitter(100)).toBe(120)
  })

  it("returns min jitter when Math.random() returns ~0", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.0001)
    expect(addJitter(100)).toBe(80)
  })

  it("rounds the result to integer", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.3)
    const result = addJitter(100)
    expect(Number.isInteger(result)).toBe(true)
  })

  it("handles large intervals", () => {
    const result = addJitter(AUTO_MAX_INTERVAL)
    expect(result).toBeGreaterThanOrEqual(Math.round(AUTO_MAX_INTERVAL * 0.8))
    expect(result).toBeLessThanOrEqual(Math.round(AUTO_MAX_INTERVAL * 1.2))
  })
})
