import { config } from "dotenv"
import { resolve } from "pathe"
import { vi } from "vitest"

config({ path: resolve(__dirname, "../.env.test") })

vi.mock("@hono/node-server", () => ({
  serve: vi.fn(),
}))

vi.mock("hono-rate-limiter", () => ({
  rateLimiter: () => async (_c: any, next: () => Promise<void>) => next(),
}))

vi.mock("../src/db/index.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/db/index")>()
  // ponytail: single shared chain mock — all methods return `this` so chaining works
  const txChain: Record<string, any> = {}
  const txMethods = [
    "select",
    "insert",
    "update",
    "delete",
    "from",
    "where",
    "values",
    "set",
    "returning",
    "execute",
    "onConflictDoNothing",
    "onConflictDoUpdate",
    "limit",
    "offset",
    "orderBy",
    "leftJoin",
    "innerJoin",
    "groupBy",
    "having",
  ]
  for (const m of txMethods) {
    txChain[m] = vi.fn().mockReturnValue(txChain)
  }
  txChain.returning = vi.fn().mockResolvedValue([])
  txChain.execute = vi.fn().mockResolvedValue([])

  return {
    ...actual,
    db: {
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
      query: vi.fn(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      values: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([]),
      execute: vi.fn().mockResolvedValue([]),
      onConflictDoUpdate: vi.fn().mockReturnThis(),
      onConflictDoNothing: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      groupBy: vi.fn().mockReturnThis(),
      having: vi.fn().mockReturnThis(),
      transaction: vi.fn().mockImplementation(async (fn: (tx: any) => Promise<any>) => fn(txChain)),
    },
  }
})

vi.mock("../src/lib/boss.ts", () => ({
  startBoss: vi.fn().mockResolvedValue(),
  boss: {
    send: vi.fn().mockResolvedValue("mock-job-id"),
    start: vi.fn().mockResolvedValue(),
    createQueue: vi.fn().mockResolvedValue(),
    work: vi.fn().mockResolvedValue(),
    schedule: vi.fn().mockResolvedValue(),
  },
}))

vi.mock("../src/cache/index.ts", () => ({
  getRedis: vi.fn().mockResolvedValue(null),
  getCached: vi
    .fn()
    .mockImplementation(async (_key: string, _ttl: number, fn: () => Promise<any>) => fn()),
  invalidateCache: vi.fn().mockResolvedValue(),
}))

vi.mock("../src/lib/safe-fetch.ts", () => ({
  safeFetch: vi.fn().mockResolvedValue({
    response: new Response("", { status: 200 }),
    text: () => "",
    bytes: new Uint8Array(0),
  }),
  assertSafeUrl: vi.fn().mockResolvedValue(),
  isBlockedUrl: vi.fn().mockResolvedValue(false),
  SafeFetchError: class SafeFetchError extends Error {
    code: string
    constructor(message: string, code: string) {
      super(message)
      this.name = "SafeFetchError"
      this.code = code
    }
  },
}))

vi.mock("../src/auth/index.ts", () => ({
  auth: {
    api: {
      getSession: vi.fn().mockResolvedValue(null),
    },
    handler: vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
      ),
  },
}))
