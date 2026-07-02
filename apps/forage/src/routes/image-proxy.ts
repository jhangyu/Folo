import { Hono } from "hono"

import { safeFetch, SafeFetchError } from "../lib/safe-fetch"

const app = new Hono()

// ponytail: per-domain semaphore, upgrade to p-limit if this grows
const MAX_CONCURRENT_PER_DOMAIN = 10
const domainQueues = new Map<string, { active: number; queue: Array<() => void> }>()

function acquireSlot(domain: string): Promise<void> {
  let entry = domainQueues.get(domain)
  if (!entry) {
    entry = { active: 0, queue: [] }
    domainQueues.set(domain, entry)
  }
  if (entry.active < MAX_CONCURRENT_PER_DOMAIN) {
    entry.active++
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => entry.queue.push(resolve))
}

function releaseSlot(domain: string) {
  const entry = domainQueues.get(domain)
  if (!entry) return
  const next = entry.queue.shift()
  if (next) {
    next()
  } else {
    entry.active--
    if (entry.active === 0) domainQueues.delete(domain)
  }
}

// GET /image-proxy?url=<url>&referer=<referer>
app.get("/", async (c) => {
  const url = c.req.query("url")
  const referer = c.req.query("referer")

  if (!url) return c.json({ error: "url parameter required" }, 400)

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return c.json({ error: "invalid url" }, 400)
  }

  const headers: Record<string, string> = {
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36",
  }
  if (referer) {
    headers.Referer = referer
    try {
      headers.Origin = new URL(referer).origin
    } catch {
      /* invalid referer URL — skip Origin header */
    }
  }

  const domain = parsed.hostname
  await acquireSlot(domain)

  try {
    const { response: upstream, bytes } = await safeFetch(url, {
      headers,
      timeoutMs: 60_000,
    })

    if (!upstream.ok) {
      return c.json({ error: `upstream ${upstream.status}` }, 502)
    }

    const contentType = upstream.headers.get("content-type") ?? ""
    if (!contentType.startsWith("image/")) {
      return c.json({ error: "not an image" }, 400)
    }

    c.header("Content-Type", contentType)
    c.header("Cache-Control", "public, max-age=86400, immutable")
    c.header("Content-Length", String(bytes.byteLength))

    return c.body(bytes.buffer as ArrayBuffer, 200)
  } catch (err) {
    if (
      err instanceof SafeFetchError &&
      (err.code === "BLOCKED_IP" || err.code === "BLOCKED_PROTOCOL")
    ) {
      return c.json({ error: "blocked host" }, 403)
    }
    const message = err instanceof Error ? err.message : "fetch failed"
    return c.json({ error: message }, 502)
  } finally {
    releaseSlot(domain)
  }
})

export { app as imageProxyRoute }
