import { lookup } from "node:dns/promises"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { assertSafeUrl, isBlockedUrl, safeFetch, SafeFetchError } from "../src/lib/safe-fetch"

// Undo the global setup mock so we test the real module
vi.unmock("../src/lib/safe-fetch.ts")

// Mock node:dns/promises before importing the module
vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(),
}))

// We need to mock global fetch for redirect + body tests
const mockFetch = vi.fn()
vi.stubGlobal("fetch", mockFetch)

const mockLookup = vi.mocked(lookup)

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockDnsResolve(address: string, family: 4 | 6 = 4) {
  mockLookup.mockResolvedValue([{ address, family }] as any)
}

function mockDnsResolveMulti(entries: Array<{ address: string; family: 4 | 6 }>) {
  mockLookup.mockResolvedValue(entries as any)
}

function mockDnsFail() {
  mockLookup.mockRejectedValue(new Error("ENOTFOUND"))
}

function createMockResponse(
  options: {
    status?: number
    headers?: Record<string, string>
    body?: Uint8Array | string | null
  } = {},
): Response {
  const { status = 200, headers = {}, body = null } = options
  const headerObj = new Headers(headers)

  let bodyStream: ReadableStream<Uint8Array> | null = null
  if (body !== null) {
    const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body
    bodyStream = new ReadableStream({
      start(controller) {
        controller.enqueue(bytes)
        controller.close()
      },
    })
  }

  return {
    status,
    ok: status >= 200 && status < 300,
    headers: headerObj,
    body: bodyStream,
  } as Response
}

// ---------------------------------------------------------------------------
// Tests: assertSafeUrl / isBlockedUrl — protocol checks
// ---------------------------------------------------------------------------

describe("safe-fetch", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe("assertSafeUrl — protocol validation", () => {
    it("allows http:// URLs", async () => {
      mockDnsResolve("93.184.216.34")
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })

    it("allows https:// URLs", async () => {
      mockDnsResolve("93.184.216.34")
      await expect(assertSafeUrl("https://example.com")).resolves.toBeUndefined()
    })

    it("blocks ftp:// protocol", async () => {
      await expect(assertSafeUrl("ftp://example.com")).rejects.toThrow(SafeFetchError)
      await expect(assertSafeUrl("ftp://example.com")).rejects.toMatchObject({
        code: "BLOCKED_PROTOCOL",
      })
    })

    it("blocks file:// protocol", async () => {
      await expect(assertSafeUrl("file:///etc/passwd")).rejects.toThrow(SafeFetchError)
    })

    it("blocks gopher:// protocol", async () => {
      await expect(assertSafeUrl("gopher://evil.com")).rejects.toThrow(SafeFetchError)
    })

    it("blocks javascript: protocol", async () => {
      await expect(assertSafeUrl("javascript:alert(1)")).rejects.toThrow()
    })

    it("throws on malformed URLs", async () => {
      await expect(assertSafeUrl("not-a-url")).rejects.toThrow()
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: IPv4 blocked ranges
  // ---------------------------------------------------------------------------

  describe("assertSafeUrl — IPv4 blocked ranges", () => {
    it("blocks 127.0.0.1 (loopback)", async () => {
      mockDnsResolve("127.0.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 127.255.255.255 (loopback range)", async () => {
      mockDnsResolve("127.255.255.255")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 10.0.0.1 (Class A private)", async () => {
      mockDnsResolve("10.0.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 172.16.0.1 (Class B private)", async () => {
      mockDnsResolve("172.16.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 172.31.255.255 (Class B private upper bound)", async () => {
      mockDnsResolve("172.31.255.255")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("allows 172.32.0.1 (outside Class B private range)", async () => {
      mockDnsResolve("172.32.0.1")
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })

    it("blocks 192.168.0.1 (Class C private)", async () => {
      mockDnsResolve("192.168.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 169.254.169.254 (cloud metadata endpoint)", async () => {
      mockDnsResolve("169.254.169.254")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 169.254.0.1 (link-local range)", async () => {
      mockDnsResolve("169.254.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 0.0.0.0 (this network)", async () => {
      mockDnsResolve("0.0.0.0")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 100.64.0.1 (carrier-grade NAT)", async () => {
      mockDnsResolve("100.64.0.1")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks 100.127.255.255 (carrier-grade NAT upper bound)", async () => {
      mockDnsResolve("100.127.255.255")
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("allows 100.128.0.1 (outside CGNAT range)", async () => {
      mockDnsResolve("100.128.0.1")
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })

    it("allows public IPs", async () => {
      mockDnsResolve("8.8.8.8")
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })

    it("blocks when ANY resolved address is private", async () => {
      mockDnsResolveMulti([
        { address: "93.184.216.34", family: 4 },
        { address: "127.0.0.1", family: 4 },
      ])
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: IPv6 blocked addresses
  // ---------------------------------------------------------------------------

  describe("assertSafeUrl — IPv6 blocked addresses", () => {
    it("blocks ::1 (IPv6 loopback)", async () => {
      mockDnsResolve("::1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks :: (IPv6 unspecified)", async () => {
      mockDnsResolve("::", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks fe80::1 (link-local)", async () => {
      mockDnsResolve("fe80::1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks fc00::1 (unique local address)", async () => {
      mockDnsResolve("fc00::1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks fd00::1 (unique local address)", async () => {
      mockDnsResolve("fd00::1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks fec0::1 (site-local deprecated)", async () => {
      mockDnsResolve("fec0::1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks ::ffff:127.0.0.1 (v4-mapped loopback)", async () => {
      mockDnsResolve("::ffff:127.0.0.1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks ::ffff:169.254.169.254 (v4-mapped cloud metadata)", async () => {
      mockDnsResolve("::ffff:169.254.169.254", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks ::ffff:10.0.0.1 (v4-mapped private)", async () => {
      mockDnsResolve("::ffff:10.0.0.1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("blocks ::ffff:192.168.1.1 (v4-mapped private)", async () => {
      mockDnsResolve("::ffff:192.168.1.1", 6)
      await expect(assertSafeUrl("http://example.com")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("allows ::ffff:8.8.8.8 (v4-mapped public)", async () => {
      mockDnsResolve("::ffff:8.8.8.8", 6)
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })

    it("allows 2001:db8::1 (public IPv6)", async () => {
      mockDnsResolve("2001:db8::1", 6)
      await expect(assertSafeUrl("http://example.com")).resolves.toBeUndefined()
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: Literal IP hostnames
  // ---------------------------------------------------------------------------

  describe("assertSafeUrl — literal IP hostnames", () => {
    it("blocks http://127.0.0.1 (literal IPv4 loopback)", async () => {
      // For literal IPs, lookup won't be called — validated directly
      await expect(assertSafeUrl("http://127.0.0.1")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
      expect(mockLookup).not.toHaveBeenCalled()
    })

    it("blocks http://[::1] (literal IPv6 loopback)", async () => {
      await expect(assertSafeUrl("http://[::1]")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
      expect(mockLookup).not.toHaveBeenCalled()
    })

    it("blocks http://169.254.169.254 (literal metadata IP)", async () => {
      await expect(assertSafeUrl("http://169.254.169.254")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: DNS failure
  // ---------------------------------------------------------------------------

  describe("assertSafeUrl — DNS failure", () => {
    it("throws DNS_FAILED when lookup rejects", async () => {
      mockDnsFail()
      await expect(assertSafeUrl("http://nonexistent.example")).rejects.toMatchObject({
        code: "DNS_FAILED",
      })
    })

    it("throws DNS_FAILED when lookup returns empty array", async () => {
      mockLookup.mockResolvedValue([] as any)
      await expect(assertSafeUrl("http://empty-dns.example")).rejects.toMatchObject({
        code: "DNS_FAILED",
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: isBlockedUrl
  // ---------------------------------------------------------------------------

  describe("isBlockedUrl", () => {
    it("returns true for blocked URLs", async () => {
      mockDnsResolve("127.0.0.1")
      expect(await isBlockedUrl("http://evil.local")).toBe(true)
    })

    it("returns false for safe URLs", async () => {
      mockDnsResolve("93.184.216.34")
      expect(await isBlockedUrl("https://example.com")).toBe(false)
    })

    it("returns true for non-http protocols", async () => {
      expect(await isBlockedUrl("ftp://example.com")).toBe(true)
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: safeFetch — basic fetch
  // ---------------------------------------------------------------------------

  describe("safeFetch — basic", () => {
    it("fetches a URL and returns text", async () => {
      mockDnsResolve("93.184.216.34")
      const body = "<rss>test feed</rss>"
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          headers: { "content-type": "application/xml; charset=utf-8" },
          body,
        }),
      )

      const result = await safeFetch("https://example.com/feed.xml")
      expect(result.response.status).toBe(200)
      expect(result.text()).toBe(body)
    })

    it("passes extra headers", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(createMockResponse({ status: 200, body: "ok" }))

      await safeFetch("https://example.com/feed.xml", {
        headers: { "If-None-Match": '"etag123"' },
      })

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com/feed.xml",
        expect.objectContaining({
          headers: expect.objectContaining({
            "User-Agent": "Folo/1.0 RSS Reader",
            "If-None-Match": '"etag123"',
          }),
          redirect: "manual",
        }),
      )
    })

    it("uses redirect: manual", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(createMockResponse({ status: 200, body: "ok" }))

      await safeFetch("https://example.com")

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ redirect: "manual" }),
      )
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: safeFetch — redirect following
  // ---------------------------------------------------------------------------

  describe("safeFetch — redirect following", () => {
    it("follows a single redirect", async () => {
      // Both hops resolve to safe IPs
      mockDnsResolve("93.184.216.34")

      // First call: 302 redirect
      mockFetch
        .mockResolvedValueOnce(
          createMockResponse({
            status: 302,
            headers: { location: "https://example.com/final" },
            body: null,
          }),
        )
        // Second call: 200 OK
        .mockResolvedValueOnce(
          createMockResponse({
            status: 200,
            body: "final content",
          }),
        )

      const result = await safeFetch("https://example.com/start")
      expect(result.text()).toBe("final content")
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it("blocks redirect to private IP", async () => {
      // First hop: safe
      mockLookup
        .mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }] as any)
        // Second hop: resolves to private
        .mockResolvedValueOnce([{ address: "10.0.0.1", family: 4 }] as any)

      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          status: 302,
          headers: { location: "http://internal.corp/secret" },
          body: null,
        }),
      )

      await expect(safeFetch("https://example.com/redirect-to-internal")).rejects.toMatchObject({
        code: "BLOCKED_IP",
      })
    })

    it("throws TOO_MANY_REDIRECTS when exceeding limit", async () => {
      mockDnsResolve("93.184.216.34")

      // 6 redirects (exceeds default max of 5)
      for (let i = 0; i < 6; i++) {
        mockFetch.mockResolvedValueOnce(
          createMockResponse({
            status: 302,
            headers: { location: `https://example.com/hop${i + 1}` },
            body: null,
          }),
        )
      }

      await expect(safeFetch("https://example.com/start")).rejects.toMatchObject({
        code: "TOO_MANY_REDIRECTS",
      })
    })

    it("handles relative redirect URLs", async () => {
      mockDnsResolve("93.184.216.34")

      mockFetch
        .mockResolvedValueOnce(
          createMockResponse({
            status: 301,
            headers: { location: "/new-path" },
            body: null,
          }),
        )
        .mockResolvedValueOnce(createMockResponse({ status: 200, body: "redirected" }))

      const result = await safeFetch("https://example.com/old-path")
      expect(result.text()).toBe("redirected")
      // The second fetch should use the resolved absolute URL
      expect(mockFetch).toHaveBeenLastCalledWith("https://example.com/new-path", expect.anything())
    })

    it("treats redirect without location header as final response", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValueOnce(
        createMockResponse({
          status: 302,
          // No location header
          body: "redirect body",
        }),
      )

      const result = await safeFetch("https://example.com")
      expect(result.text()).toBe("redirect body")
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: safeFetch — body size limits
  // ---------------------------------------------------------------------------

  describe("safeFetch — body size limits", () => {
    it("rejects response with Content-Length exceeding max", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          headers: { "content-length": "20000000" }, // 20 MB
          body: "tiny", // actual body is small, but header says big
        }),
      )

      await expect(safeFetch("https://example.com/huge")).rejects.toMatchObject({
        code: "BODY_TOO_LARGE",
      })
    })

    it("rejects response when streamed body exceeds max", async () => {
      mockDnsResolve("93.184.216.34")

      // Create a response with a stream that produces more than the cap
      const maxBytes = 1024 // Use a small cap for test
      const chunk = new Uint8Array(600)
      chunk.fill(65) // 'A'

      const bodyStream = new ReadableStream({
        start(controller) {
          // Two chunks of 600 bytes = 1200 > 1024
          controller.enqueue(chunk)
          controller.enqueue(chunk)
          controller.close()
        },
      })

      mockFetch.mockResolvedValue({
        status: 200,
        ok: true,
        headers: new Headers(),
        body: bodyStream,
      } as Response)

      await expect(
        safeFetch("https://example.com/stream", { maxBodyBytes: maxBytes }),
      ).rejects.toMatchObject({
        code: "BODY_TOO_LARGE",
      })
    })

    it("allows response within size limit", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          headers: { "content-length": "100" },
          body: "small body",
        }),
      )

      const result = await safeFetch("https://example.com/small")
      expect(result.text()).toBe("small body")
    })

    it("handles empty body (null body stream)", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 204,
          body: null,
        }),
      )

      const result = await safeFetch("https://example.com/empty")
      expect(result.bytes.length).toBe(0)
      expect(result.text()).toBe("")
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: safeFetch — charset decoding
  // ---------------------------------------------------------------------------

  describe("safeFetch — charset decoding", () => {
    it("decodes UTF-8 by default", async () => {
      mockDnsResolve("93.184.216.34")
      const text = "Hello, 世界!"
      const encoded = new TextEncoder().encode(text)
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          body: encoded,
        }),
      )

      const result = await safeFetch("https://example.com/utf8")
      expect(result.text()).toBe(text)
    })

    it("decodes charset from Content-Type header", async () => {
      mockDnsResolve("93.184.216.34")

      // Encode "Привет" in windows-1251
      const win1251Bytes = new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]) // "Привет" in windows-1251
      const bodyStream = new ReadableStream({
        start(controller) {
          controller.enqueue(win1251Bytes)
          controller.close()
        },
      })

      mockFetch.mockResolvedValue({
        status: 200,
        ok: true,
        headers: new Headers({ "content-type": "text/xml; charset=windows-1251" }),
        body: bodyStream,
      } as Response)

      const result = await safeFetch("https://example.com/win1251")
      expect(result.text()).toBe("Привет")
    })

    it("decodes charset from XML prolog encoding declaration", async () => {
      mockDnsResolve("93.184.216.34")

      // Build XML with windows-1251 prolog declaration and windows-1251 encoded body
      const prologAscii = '<?xml version="1.0" encoding="windows-1251"?>\n<root>'
      const prologBytes = new TextEncoder().encode(prologAscii) // ASCII-safe prolog
      const contentBytes = new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]) // "Привет" in windows-1251
      const closingBytes = new TextEncoder().encode("</root>")

      const fullBytes = new Uint8Array(
        prologBytes.length + contentBytes.length + closingBytes.length,
      )
      fullBytes.set(prologBytes, 0)
      fullBytes.set(contentBytes, prologBytes.length)
      fullBytes.set(closingBytes, prologBytes.length + contentBytes.length)

      const bodyStream = new ReadableStream({
        start(controller) {
          controller.enqueue(fullBytes)
          controller.close()
        },
      })

      mockFetch.mockResolvedValue({
        status: 200,
        ok: true,
        headers: new Headers({ "content-type": "application/xml" }), // No charset in header
        body: bodyStream,
      } as Response)

      const result = await safeFetch("https://example.com/xml-prolog")
      expect(result.text()).toContain("Привет")
    })

    it("falls back to UTF-8 for unknown charset", async () => {
      mockDnsResolve("93.184.216.34")
      const text = "hello"
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          headers: { "content-type": "text/xml; charset=totally-fake-charset" },
          body: text,
        }),
      )

      const result = await safeFetch("https://example.com/unknown-charset")
      expect(result.text()).toBe(text)
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: safeFetch — timeout
  // ---------------------------------------------------------------------------

  describe("safeFetch — timeout and fetch errors", () => {
    it("passes an AbortSignal to fetch", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(createMockResponse({ status: 200, body: "ok" }))

      await safeFetch("https://example.com")

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          signal: expect.any(AbortSignal),
        }),
      )
    })

    it("wraps fetch errors in SafeFetchError", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockRejectedValue(new TypeError("fetch failed"))

      await expect(safeFetch("https://example.com")).rejects.toMatchObject({
        code: "FETCH_FAILED",
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: SafeFetchError
  // ---------------------------------------------------------------------------

  describe("SafeFetchError", () => {
    it("has correct name and code", () => {
      const err = new SafeFetchError("test", "BLOCKED_IP")
      expect(err.name).toBe("SafeFetchError")
      expect(err.code).toBe("BLOCKED_IP")
      expect(err.message).toBe("test")
      expect(err).toBeInstanceOf(Error)
      expect(err).toBeInstanceOf(SafeFetchError)
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: text() caching
  // ---------------------------------------------------------------------------

  describe("safeFetch — text() caching", () => {
    it("returns the same decoded text on multiple calls", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(createMockResponse({ status: 200, body: "cached text" }))

      const result = await safeFetch("https://example.com")
      const t1 = result.text()
      const t2 = result.text()
      expect(t1).toBe(t2)
      expect(t1).toBe("cached text")
    })
  })

  // ---------------------------------------------------------------------------
  // Tests: configurable options
  // ---------------------------------------------------------------------------

  describe("safeFetch — configurable options", () => {
    it("respects custom maxRedirects", async () => {
      mockDnsResolve("93.184.216.34")

      // 2 redirects with maxRedirects=1
      mockFetch
        .mockResolvedValueOnce(
          createMockResponse({
            status: 302,
            headers: { location: "https://example.com/hop1" },
            body: null,
          }),
        )
        .mockResolvedValueOnce(
          createMockResponse({
            status: 302,
            headers: { location: "https://example.com/hop2" },
            body: null,
          }),
        )

      await expect(safeFetch("https://example.com", { maxRedirects: 1 })).rejects.toMatchObject({
        code: "TOO_MANY_REDIRECTS",
      })
    })

    it("respects custom maxBodyBytes", async () => {
      mockDnsResolve("93.184.216.34")
      mockFetch.mockResolvedValue(
        createMockResponse({
          status: 200,
          headers: { "content-length": "500" },
          body: "x".repeat(500),
        }),
      )

      // maxBodyBytes=100 but content-length says 500
      await expect(safeFetch("https://example.com", { maxBodyBytes: 100 })).rejects.toMatchObject({
        code: "BODY_TOO_LARGE",
      })
    })
  })
})
