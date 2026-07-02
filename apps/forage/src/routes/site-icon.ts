import { Hono } from "hono"

import { safeFetch } from "../lib/safe-fetch"

const app = new Hono()

// Basic domain validation — must look like a real hostname (no spaces, at least one dot or is a valid TLD)
const VALID_DOMAIN_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i

const FETCH_TIMEOUT_MS = 10_000

async function fetchIcon(url: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  try {
    const { response: res, bytes } = await safeFetch(url, { timeoutMs: FETCH_TIMEOUT_MS })
    if (!res.ok) return null
    const contentType = res.headers.get("content-type") ?? ""
    if (!contentType.startsWith("image/")) return null
    return { bytes, contentType }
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

  // Primary: Google favicon service
  const googleUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(trimmed)}&sz=64`
  let result = await fetchIcon(googleUrl)

  // Fallback: direct favicon.ico on the domain
  if (!result) {
    const directUrl = `https://${trimmed}/favicon.ico`
    result = await fetchIcon(directUrl)
  }

  if (!result) {
    return c.json({ error: "could not fetch icon" }, 502)
  }

  c.header("Content-Type", result.contentType)
  c.header("Cache-Control", "public, max-age=604800")
  c.header("Content-Length", String(result.bytes.byteLength))

  return c.body(result.bytes.buffer as ArrayBuffer, 200)
})

export { app as siteIconRoute }
