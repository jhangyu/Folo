import { Hono } from "hono"

const app = new Hono()

// Basic domain validation — must look like a real hostname (no spaces, at least one dot or is a valid TLD)
// eslint-disable-next-line regexp/no-unused-capturing-group, no-useless-escape
const VALID_DOMAIN_RE =
  /^[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9\-]{0,61}[a-z0-9])?)*$/i

// Block private/loopback addresses to prevent SSRF
const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^0\./,
  /^\[::1\]$/,
]

const isBlockedHost = (hostname: string): boolean =>
  BLOCKED_HOST_PATTERNS.some((p) => p.test(hostname))

const FETCH_TIMEOUT_MS = 10_000

async function fetchIcon(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!res.ok) return null
    const contentType = res.headers.get("content-type") ?? ""
    if (!contentType.startsWith("image/")) return null
    return res
  } catch {
    return null
  }
}

// GET /site-icon?domain={domain}
app.get("/", async (c) => {
  const domain = c.req.query("domain")

  if (!domain || domain.trim() === "") {
    return c.json({ error: "domain parameter required" }, 400)
  }

  const trimmed =
    (
      domain
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .split("/")[0] ?? ""
    ).split("?")[0] ?? ""

  if (!trimmed || !VALID_DOMAIN_RE.test(trimmed)) {
    return c.json({ error: "invalid domain" }, 400)
  }

  if (isBlockedHost(trimmed)) {
    return c.json({ error: "blocked host" }, 403)
  }

  // Primary: Google favicon service
  const googleUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(trimmed)}&sz=64`
  let upstream = await fetchIcon(googleUrl)

  // Fallback: direct favicon.ico on the domain
  if (!upstream) {
    const directUrl = `https://${trimmed}/favicon.ico`
    upstream = await fetchIcon(directUrl)
  }

  if (!upstream) {
    return c.json({ error: "could not fetch icon" }, 502)
  }

  const contentType = upstream.headers.get("content-type") ?? "image/x-icon"

  c.header("Content-Type", contentType)
  c.header("Cache-Control", "public, max-age=604800")

  const contentLength = upstream.headers.get("content-length")
  if (contentLength) c.header("Content-Length", contentLength)

  if (!upstream.body) {
    return c.body(null, 204)
  }

  return c.body(upstream.body, 200)
})

export { app as siteIconRoute }
