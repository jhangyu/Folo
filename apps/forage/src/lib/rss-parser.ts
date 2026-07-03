import { XMLParser } from "fast-xml-parser"

const XML_PARSER = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" })

export interface ParsedEntry {
  title: string
  url: string
  guid: string
  content: string
  author: string
  authorUrl: string
  publishedAt: string
  attachments: { url: string; mime_type: string; size_in_bytes: string }[]
  media: { url: string; type: string; width?: number; height?: number }[]
  insertedAt: string
  description: string
  categories: string[]
  language: string
}

export interface ParsedFeed {
  title: string
  description: string
  siteUrl: string
  language: string
  ttl: number | null
  entries: ParsedEntry[]
}

function str(val: unknown): string {
  if (val === null || val === undefined) return ""
  if (typeof val === "string") return val
  if (typeof val === "number" || typeof val === "boolean") return String(val)
  if (typeof val === "object" && "#text" in (val as Record<string, unknown>)) {
    return str((val as Record<string, unknown>)["#text"])
  }
  return ""
}

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === null || val === undefined) return []
  return Array.isArray(val) ? val : [val]
}

function toISO(dateStr: string): string {
  if (!dateStr) return ""
  try {
    return new Date(dateStr).toISOString()
  } catch {
    return ""
  }
}

function extractImages(
  html: string,
): { url: string; type: string; width?: number; height?: number }[] {
  const media: { url: string; type: string; width?: number; height?: number }[] = []
  const regex =
    /<img[^>]+src=["']([^"']+)["'](?:[^>]*?width=["'](\d+)["'])?(?:[^>]*?height=["'](\d+)["'])?/gi
  let match: RegExpExecArray | null

  while ((match = regex.exec(html)) !== null) {
    media.push({
      url: match[1]!,
      type: "photo",
      width: match[2] ? Number(match[2]) : undefined,
      height: match[3] ? Number(match[3]) : undefined,
    })
  }
  return media
}

function stripHTML(html: string): string {
  return html.replaceAll(/<[^>]*>/g, "")
}

function buildDescription(content: string): string {
  const stripped = stripHTML(content).trim()
  if (stripped.length <= 200) return stripped
  return `${stripped.slice(0, 200)}…`
}

function findAtomLink(links: unknown, rel: string): string {
  const arr = toArray(links as Record<string, unknown> | Record<string, unknown>[] | undefined)
  const alternate = arr.find((l) => str(l["@_rel"]) === rel || (!l["@_rel"] && rel === "alternate"))
  if (alternate) return str(alternate["@_href"])
  if (arr.length > 0) return str(arr[0]!["@_href"])
  return ""
}

function parseRSSEntry(item: Record<string, unknown>): ParsedEntry {
  const insertedAt = new Date().toISOString()

  const title = str(item["title"])
  const url = str(item["link"])

  const guidRaw = item["guid"]
  let guid: string
  if (
    typeof guidRaw === "object" &&
    guidRaw !== null &&
    "#text" in (guidRaw as Record<string, unknown>)
  ) {
    guid = str((guidRaw as Record<string, unknown>)["#text"])
  } else {
    guid = str(guidRaw)
  }
  if (!guid) guid = url

  const contentEncoded = str(item["content:encoded"])
  const descriptionTag = str(item["description"])
  const content = contentEncoded || descriptionTag

  const author = str(item["author"]) || str(item["dc:creator"])
  const authorUrl = ""
  const publishedAt = toISO(str(item["pubDate"]))
  const categories = toArray(item["category"])
    .map((c) => (typeof c === "string" ? c : str(c)))
    .filter(Boolean)
  const language = ""

  // Attachments from enclosure
  const attachments: ParsedEntry["attachments"] = []
  if (item["enclosure"]) {
    const enclosures = toArray(
      item["enclosure"] as Record<string, unknown> | Record<string, unknown>[],
    )
    for (const enc of enclosures) {
      attachments.push({
        url: str(enc["@_url"]),
        mime_type: str(enc["@_type"]) || "application/octet-stream",
        size_in_bytes: str(enc["@_length"]) || "0",
      })
    }
  }

  // Attachments from media:content (RSS media namespace)
  if (attachments.length === 0 && item["media:content"]) {
    const mediaItems = toArray(
      item["media:content"] as Record<string, unknown> | Record<string, unknown>[],
    )
    for (const mc of mediaItems) {
      const mcUrl = str((mc as Record<string, unknown>)["@_url"])
      if (mcUrl) {
        attachments.push({
          url: mcUrl,
          mime_type: str((mc as Record<string, unknown>)["@_type"]) || "image/jpeg",
          size_in_bytes: str((mc as Record<string, unknown>)["@_fileSize"]) || "0",
        })
        break // only take first
      }
    }
  }

  // Attachments from media:thumbnail
  if (attachments.length === 0 && item["media:thumbnail"]) {
    const thumbs = toArray(
      item["media:thumbnail"] as Record<string, unknown> | Record<string, unknown>[],
    )
    if (thumbs.length > 0) {
      const thumbUrl = str((thumbs[0] as Record<string, unknown>)["@_url"])
      if (thumbUrl) {
        attachments.push({ url: thumbUrl, mime_type: "image/jpeg", size_in_bytes: "0" })
      }
    }
  }

  const contentImages = extractImages(content)
  const media: ParsedEntry["media"] = []
  const seenMediaUrls = new Set<string>()

  // Prepend attachment URL as first media item (matches production behavior)
  if (attachments.length > 0) {
    media.push({ url: attachments[0]!.url, type: "photo" })
    seenMediaUrls.add(attachments[0]!.url)
  }
  // Add all content images, deduplicating against attachment
  for (const img of contentImages) {
    if (!seenMediaUrls.has(img.url)) {
      seenMediaUrls.add(img.url)
      media.push(img)
    }
  }

  // If no attachments but has media from content, add first image as attachment
  if (attachments.length === 0 && media.length > 0) {
    attachments.push({ url: media[0]!.url, mime_type: "image/jpeg", size_in_bytes: "0" })
  }

  return {
    title,
    url,
    guid,
    content,
    author,
    authorUrl,
    publishedAt,
    attachments,
    media,
    insertedAt,
    description:
      contentEncoded && descriptionTag
        ? buildDescription(descriptionTag)
        : buildDescription(content),
    categories,
    language,
  }
}

function parseAtomEntry(entry: Record<string, unknown>): ParsedEntry {
  const insertedAt = new Date().toISOString()

  const title = str(entry["title"])

  const linkRaw = entry["link"]
  let url: string
  if (Array.isArray(linkRaw)) {
    url = findAtomLink(linkRaw, "alternate")
  } else if (typeof linkRaw === "object" && linkRaw !== null) {
    url = str((linkRaw as Record<string, unknown>)["@_href"])
  } else {
    url = str(linkRaw)
  }

  const guid = str(entry["id"]) || url

  const contentRaw = entry["content"]
  let content: string
  if (
    typeof contentRaw === "object" &&
    contentRaw !== null &&
    "#text" in (contentRaw as Record<string, unknown>)
  ) {
    content = str((contentRaw as Record<string, unknown>)["#text"])
  } else {
    content = str(contentRaw)
  }
  if (!content) content = str(entry["summary"])

  const authorRaw = entry["author"] as Record<string, unknown> | undefined
  const author = authorRaw ? str(authorRaw["name"]) : ""
  const authorUrl = authorRaw ? str(authorRaw["uri"]) : ""

  const publishedAt = toISO(str(entry["published"]) || str(entry["updated"]))
  const categories = toArray(entry["category"])
    .map((c) => str((c as Record<string, unknown>)["@_term"]) || str(c))
    .filter(Boolean)
  const language = ""

  const attachments: ParsedEntry["attachments"] = []

  // Atom media:content / media:thumbnail
  if (entry["media:content"]) {
    const mediaItems = toArray(
      entry["media:content"] as Record<string, unknown> | Record<string, unknown>[],
    )
    for (const mc of mediaItems) {
      const mcUrl = str((mc as Record<string, unknown>)["@_url"])
      if (mcUrl) {
        attachments.push({
          url: mcUrl,
          mime_type: str((mc as Record<string, unknown>)["@_type"]) || "image/jpeg",
          size_in_bytes: str((mc as Record<string, unknown>)["@_fileSize"]) || "0",
        })
        break
      }
    }
  }
  if (attachments.length === 0 && entry["media:thumbnail"]) {
    const thumbs = toArray(
      entry["media:thumbnail"] as Record<string, unknown> | Record<string, unknown>[],
    )
    if (thumbs.length > 0) {
      const thumbUrl = str((thumbs[0] as Record<string, unknown>)["@_url"])
      if (thumbUrl) {
        attachments.push({ url: thumbUrl, mime_type: "image/jpeg", size_in_bytes: "0" })
      }
    }
  }

  const contentImages = extractImages(content)
  const media: ParsedEntry["media"] = []
  const seenMediaUrls = new Set<string>()
  if (attachments.length > 0) {
    media.push({ url: attachments[0]!.url, type: "photo" })
    seenMediaUrls.add(attachments[0]!.url)
  }
  for (const img of contentImages) {
    if (!seenMediaUrls.has(img.url)) {
      seenMediaUrls.add(img.url)
      media.push(img)
    }
  }
  if (attachments.length === 0 && media.length > 0) {
    attachments.push({ url: media[0]!.url, mime_type: "image/jpeg", size_in_bytes: "0" })
  }

  return {
    title,
    url,
    guid,
    content,
    author,
    authorUrl,
    publishedAt,
    attachments,
    media,
    insertedAt,
    description: buildDescription(content),
    categories,
    language,
  }
}

export function parseRSSXML(xml: string): ParsedFeed {
  const doc = XML_PARSER.parse(xml) as Record<string, unknown>

  if (doc["rss"]) {
    const rss = doc["rss"] as Record<string, unknown>
    const channel = rss["channel"] as Record<string, unknown>

    const title = str(channel["title"])
    const description = str(channel["description"])
    const siteUrl = str(channel["link"])
    const language = str(channel["language"])
    const ttl = channel["ttl"] ? Number(str(channel["ttl"])) || null : null

    const rawItems = toArray(channel["item"] as Record<string, unknown> | Record<string, unknown>[])
    const entries = rawItems.map((item) => parseRSSEntry(item as Record<string, unknown>))

    return { title, description, siteUrl, language, ttl, entries }
  }

  if (doc["feed"]) {
    const feed = doc["feed"] as Record<string, unknown>

    const title = str(feed["title"])
    const description = str(feed["subtitle"])
    const language = str((feed as Record<string, unknown>)["@_xml:lang"]) || ""

    const linkRaw = feed["link"]
    let siteUrl: string
    if (Array.isArray(linkRaw)) {
      siteUrl = findAtomLink(linkRaw, "alternate")
    } else if (typeof linkRaw === "object" && linkRaw !== null) {
      siteUrl = str((linkRaw as Record<string, unknown>)["@_href"])
    } else {
      siteUrl = str(linkRaw)
    }

    const ttl = null
    const rawEntries = toArray(feed["entry"] as Record<string, unknown> | Record<string, unknown>[])
    const entries = rawEntries.map((entry) => parseAtomEntry(entry as Record<string, unknown>))

    return { title, description, siteUrl, language, ttl, entries }
  }

  throw new Error("Unknown feed format")
}
