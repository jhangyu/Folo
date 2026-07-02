/**
 * Unified SSRF-safe fetch module.
 *
 * Consolidates all outbound-fetch protection: protocol allowlist, DNS resolution
 * with private-IP blocking (v4 + v6 + mapped), manual redirect following with
 * per-hop re-validation, response size caps, and charset-aware text decoding.
 *
 * TOCTOU / DNS-rebinding note:
 * There is a residual time-of-check-time-of-use gap: we resolve DNS and validate
 * the IPs, then pass the original hostname to fetch() which resolves again. A
 * malicious DNS server could return a safe IP on the first lookup and a private IP
 * on the second (DNS rebinding). Closing this gap requires a custom undici
 * Dispatcher that pins the resolved address — accepted risk for v1.
 */

import { lookup } from "node:dns/promises"

// ---------------------------------------------------------------------------
// Configuration defaults
// ---------------------------------------------------------------------------

const DEFAULT_MAX_BODY_BYTES = 10 * 1024 * 1024 // 10 MB
const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_MAX_REDIRECTS = 5

// ---------------------------------------------------------------------------
// Blocked IPv4 ranges (CIDR)
// ---------------------------------------------------------------------------

interface Ipv4Cidr {
  base: number
  mask: number
}

function parseIpv4(ip: string): number | null {
  const parts = ip.split(".")
  if (parts.length !== 4) return null
  let num = 0
  for (const part of parts) {
    const n = Number(part)
    if (!Number.isInteger(n) || n < 0 || n > 255) return null
    num = (num << 8) | n
  }
  // Convert to unsigned 32-bit
  return num >>> 0
}

function cidr(ip: string, prefix: number): Ipv4Cidr {
  const base = parseIpv4(ip)!
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0
  return { base: (base & mask) >>> 0, mask }
}

const BLOCKED_IPV4_CIDRS: Ipv4Cidr[] = [
  cidr("127.0.0.0", 8), // Loopback
  cidr("10.0.0.0", 8), // Private (Class A)
  cidr("172.16.0.0", 12), // Private (Class B)
  cidr("192.168.0.0", 16), // Private (Class C)
  cidr("169.254.0.0", 16), // Link-local / cloud metadata
  cidr("0.0.0.0", 8), // "This" network
  cidr("100.64.0.0", 10), // Carrier-grade NAT (RFC 6598)
]

function isBlockedIpv4(ip: string): boolean {
  const num = parseIpv4(ip)
  if (num === null) return false
  for (const { base, mask } of BLOCKED_IPV4_CIDRS) {
    if ((num & mask) >>> 0 === base) return true
  }
  return false
}

// ---------------------------------------------------------------------------
// Blocked IPv6 addresses / prefixes
// ---------------------------------------------------------------------------

/**
 * Parse an IPv6 address string into 8 x 16-bit groups.
 * Handles :: expansion and mixed notation like ::ffff:1.2.3.4.
 */
function parseIpv6(ip: string): number[] | null {
  // Handle IPv4-mapped IPv6 like ::ffff:192.168.0.1
  // Convert the v4 suffix to two hex groups, then parse as pure IPv6.
  const v4MappedMatch = ip.match(/^(.*):(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/)
  if (v4MappedMatch) {
    const prefix = v4MappedMatch[1]!
    const v4 = v4MappedMatch[2]!
    const v4num = parseIpv4(v4)
    if (v4num === null) return null
    const hi = ((v4num >>> 16) & 0xffff).toString(16)
    const lo = (v4num & 0xffff).toString(16)
    // Reconstruct as pure IPv6: e.g. "::ffff:127.0.0.1" → "::ffff:7f00:1"
    return parseIpv6Pure(`${prefix}:${hi}:${lo}`)
  }
  return parseIpv6Pure(ip)
}

function parseIpv6Pure(ip: string): number[] | null {
  if (ip === "::") return [0, 0, 0, 0, 0, 0, 0, 0]

  const doubleColonIdx = ip.indexOf("::")
  let left: string[] = []
  let right: string[] = []

  if (doubleColonIdx !== -1) {
    const leftPart = ip.slice(0, doubleColonIdx)
    const rightPart = ip.slice(doubleColonIdx + 2)
    left = leftPart ? leftPart.split(":") : []
    right = rightPart ? rightPart.split(":") : []
    if (left.length + right.length > 8) return null
  } else {
    left = ip.split(":")
    if (left.length !== 8) return null
  }

  const groups: number[] = []
  for (const g of left) {
    const n = Number.parseInt(g, 16)
    if (Number.isNaN(n) || n < 0 || n > 0xffff) return null
    groups.push(n)
  }
  // Fill zeros for ::
  const zerosNeeded = 8 - left.length - right.length
  for (let i = 0; i < zerosNeeded; i++) groups.push(0)
  for (const g of right) {
    const n = Number.parseInt(g, 16)
    if (Number.isNaN(n) || n < 0 || n > 0xffff) return null
    groups.push(n)
  }

  return groups.length === 8 ? groups : null
}

/** Check if an IPv6 address is ::ffff:x.x.x.x (v4-mapped) and extract the v4 */
function extractMappedV4(groups: number[]): string | null {
  // ::ffff:x:y — groups[0..4] === 0, groups[5] === 0xffff
  if (
    groups[0] === 0 &&
    groups[1] === 0 &&
    groups[2] === 0 &&
    groups[3] === 0 &&
    groups[4] === 0 &&
    groups[5] === 0xffff
  ) {
    const hi = groups[6]!
    const lo = groups[7]!
    const a = (hi >> 8) & 0xff
    const b = hi & 0xff
    const c = (lo >> 8) & 0xff
    const d = lo & 0xff
    return `${a}.${b}.${c}.${d}`
  }
  return null
}

function isBlockedIpv6(ip: string): boolean {
  const groups = parseIpv6(ip)
  if (!groups || groups.length !== 8) return false

  // Check v4-mapped addresses against v4 blocked ranges
  const mappedV4 = extractMappedV4(groups)
  if (mappedV4 !== null) {
    return isBlockedIpv4(mappedV4)
  }

  // ::1 — loopback
  const isLoopback = groups.slice(0, 7).every((g) => g === 0) && groups[7] === 1
  if (isLoopback) return true

  // :: — unspecified
  const isUnspecified = groups.every((g) => g === 0)
  if (isUnspecified) return true

  // fe80::/10 — link-local
  if ((groups[0]! & 0xffc0) === 0xfe80) return true

  // fc00::/7 — unique local address
  if ((groups[0]! & 0xfe00) === 0xfc00) return true

  // fec0::/10 — site-local (deprecated but still blocked)
  if ((groups[0]! & 0xffc0) === 0xfec0) return true

  return false
}

// ---------------------------------------------------------------------------
// Public: IP/URL validation
// ---------------------------------------------------------------------------

function isBlockedIp(ip: string): boolean {
  return isBlockedIpv4(ip) || isBlockedIpv6(ip)
}

/**
 * Validate a URL's protocol. Returns the parsed URL or throws.
 */
function validateProtocol(url: string): URL {
  const parsed = new URL(url) // throws on malformed
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SafeFetchError(`Blocked protocol: ${parsed.protocol}`, "BLOCKED_PROTOCOL")
  }
  return parsed
}

/**
 * Resolve the hostname via DNS and check all resolved addresses against
 * the blocked IP ranges. Throws if any resolved address is blocked.
 */
async function validateDns(hostname: string): Promise<void> {
  // If hostname is already a literal IP, validate directly
  if (parseIpv4(hostname) !== null) {
    if (isBlockedIpv4(hostname)) {
      throw new SafeFetchError(`Blocked IP: ${hostname}`, "BLOCKED_IP")
    }
    return
  }
  if (parseIpv6(hostname) !== null) {
    if (isBlockedIpv6(hostname)) {
      throw new SafeFetchError(`Blocked IP: ${hostname}`, "BLOCKED_IP")
    }
    return
  }

  // DNS resolution — resolve all addresses
  let addresses: Array<{ address: string; family: number }>
  try {
    addresses = await lookup(hostname, { all: true })
  } catch {
    throw new SafeFetchError(`DNS resolution failed for ${hostname}`, "DNS_FAILED")
  }

  if (addresses.length === 0) {
    throw new SafeFetchError(`DNS resolved no addresses for ${hostname}`, "DNS_FAILED")
  }

  for (const { address } of addresses) {
    if (isBlockedIp(address)) {
      throw new SafeFetchError(
        `DNS resolved to blocked IP ${address} for ${hostname}`,
        "BLOCKED_IP",
      )
    }
  }
}

// ---------------------------------------------------------------------------
// Public: assertSafeUrl — cheap pre-validation (protocol + DNS)
// ---------------------------------------------------------------------------

/**
 * Validate that a URL is safe to fetch: protocol must be http/https and
 * all DNS-resolved addresses must be outside blocked private/loopback ranges.
 *
 * Throws `SafeFetchError` on failure.
 */
export async function assertSafeUrl(url: string): Promise<void> {
  const parsed = validateProtocol(url)
  // Strip brackets from IPv6 hostnames (URL parser wraps them: [::1] -> ::1)
  const hostname = parsed.hostname.replaceAll(/^\[|\]$/g, "")
  await validateDns(hostname)
}

/**
 * Convenience boolean wrapper around assertSafeUrl.
 * Returns true if the URL would be blocked by SSRF checks.
 */
export async function isBlockedUrl(url: string): Promise<boolean> {
  try {
    await assertSafeUrl(url)
    return false
  } catch {
    return true
  }
}

// ---------------------------------------------------------------------------
// Error type
// ---------------------------------------------------------------------------

export type SafeFetchErrorCode =
  | "BLOCKED_PROTOCOL"
  | "BLOCKED_IP"
  | "DNS_FAILED"
  | "TOO_MANY_REDIRECTS"
  | "BODY_TOO_LARGE"
  | "FETCH_FAILED"

export class SafeFetchError extends Error {
  code: SafeFetchErrorCode

  constructor(message: string, code: SafeFetchErrorCode) {
    super(message)
    this.name = "SafeFetchError"
    this.code = code
  }
}

// ---------------------------------------------------------------------------
// Public: safeFetch
// ---------------------------------------------------------------------------

export interface SafeFetchOptions {
  /** Maximum response body size in bytes. Default: 10 MB. */
  maxBodyBytes?: number
  /** Request timeout in milliseconds. Default: 30 000. */
  timeoutMs?: number
  /** Maximum number of redirects to follow. Default: 5. */
  maxRedirects?: number
  /** Additional headers to send. */
  headers?: Record<string, string>
}

export interface SafeFetchResult {
  /** The final Response object (body already consumed). */
  response: Response
  /** Decode the response body as text, respecting Content-Type charset and XML prolog encoding. */
  text: () => string
  /** Raw body bytes. */
  bytes: Uint8Array
}

/**
 * Fetch a URL with full SSRF protection:
 * 1. Protocol allowlist (http/https only)
 * 2. DNS resolution + private-IP validation on every hop
 * 3. Manual redirect following with per-hop re-validation
 * 4. Response body size cap (streamed, aborted on excess)
 * 5. Charset-aware text decoding
 */
export async function safeFetch(
  url: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResult> {
  const {
    maxBodyBytes = DEFAULT_MAX_BODY_BYTES,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    headers: extraHeaders = {},
  } = options

  let currentUrl = url
  let redirectCount = 0

  // Outer AbortController for overall timeout
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    while (true) {
      // Validate each hop
      await assertSafeUrl(currentUrl)

      const response = await fetch(currentUrl, {
        headers: {
          "User-Agent": "Folo/1.0 RSS Reader",
          ...extraHeaders,
        },
        redirect: "manual",
        signal: controller.signal,
      }).catch((err) => {
        throw new SafeFetchError(
          `Fetch failed for ${currentUrl}: ${err instanceof Error ? err.message : String(err)}`,
          "FETCH_FAILED",
        )
      })

      // Handle redirects manually
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location")
        if (!location) {
          // No location header — treat as final response
          return await consumeResponse(response, maxBodyBytes, controller)
        }

        redirectCount++
        if (redirectCount > maxRedirects) {
          throw new SafeFetchError(`Too many redirects (max ${maxRedirects})`, "TOO_MANY_REDIRECTS")
        }

        // Resolve relative redirect URLs
        currentUrl = new URL(location, currentUrl).href
        // Discard the redirect response body
        await response.body?.cancel().catch(() => {})
        continue
      }

      return await consumeResponse(response, maxBodyBytes, controller)
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

// ---------------------------------------------------------------------------
// Response body consumption with size cap + charset decoding
// ---------------------------------------------------------------------------

async function consumeResponse(
  response: Response,
  maxBodyBytes: number,
  controller: AbortController,
): Promise<SafeFetchResult> {
  // Pre-check Content-Length if available
  const contentLength = response.headers.get("content-length")
  if (contentLength) {
    const length = Number.parseInt(contentLength, 10)
    if (!Number.isNaN(length) && length > maxBodyBytes) {
      controller.abort()
      throw new SafeFetchError(
        `Response Content-Length ${length} exceeds max ${maxBodyBytes} bytes`,
        "BODY_TOO_LARGE",
      )
    }
  }

  // Stream-read with hard byte cap
  const bytes = await readBodyWithCap(response, maxBodyBytes, controller)

  // Build the result with lazy charset-aware text decoding
  const contentType = response.headers.get("content-type") || ""

  let cachedText: string | undefined
  return {
    response,
    bytes,
    text: () => {
      if (cachedText === undefined) {
        cachedText = decodeText(bytes, contentType)
      }
      return cachedText
    },
  }
}

async function readBodyWithCap(
  response: Response,
  maxBytes: number,
  controller: AbortController,
): Promise<Uint8Array> {
  if (!response.body) {
    return new Uint8Array(0)
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalLength = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      totalLength += value.byteLength
      if (totalLength > maxBytes) {
        controller.abort()
        throw new SafeFetchError(`Response body exceeds max ${maxBytes} bytes`, "BODY_TOO_LARGE")
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  // Concatenate chunks
  if (chunks.length === 1) return chunks[0]!
  const result = new Uint8Array(totalLength)
  let offset = 0
  for (const chunk of chunks) {
    result.set(chunk, offset)
    offset += chunk.byteLength
  }
  return result
}

// ---------------------------------------------------------------------------
// Charset-aware text decoding
// ---------------------------------------------------------------------------

/**
 * Decode bytes to text, resolving charset from (in priority order):
 * 1. Content-Type header charset parameter
 * 2. XML prolog encoding declaration (<?xml ... encoding="..."?>)
 * 3. UTF-8 fallback
 */
function decodeText(bytes: Uint8Array, contentType: string): string {
  // 1. Try charset from Content-Type header
  const headerCharset = extractCharsetFromContentType(contentType)
  if (headerCharset) {
    return decodeWithCharset(bytes, headerCharset)
  }

  // 2. Try XML prolog (peek at first ~200 bytes as ASCII to find encoding)
  const prologCharset = extractCharsetFromXmlProlog(bytes)
  if (prologCharset) {
    return decodeWithCharset(bytes, prologCharset)
  }

  // 3. Default to UTF-8
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes)
}

function extractCharsetFromContentType(contentType: string): string | null {
  // Match charset=xxx or charset="xxx"
  const match = contentType.match(/charset\s*=\s*"?([^";,\s]+)"?/i)
  return match?.[1] ?? null
}

function extractCharsetFromXmlProlog(bytes: Uint8Array): string | null {
  // Read first 200 bytes as ASCII to find <?xml ... encoding="..." ?>
  const head = new TextDecoder("ascii", { fatal: false }).decode(bytes.slice(0, 200))
  const match = head.match(/<\?xml[^?]*encoding\s*=\s*["']([^"']+)["']/i)
  return match?.[1] ?? null
}

function decodeWithCharset(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset, { fatal: false }).decode(bytes)
  } catch {
    // Unknown charset label — fall back to UTF-8
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes)
  }
}
