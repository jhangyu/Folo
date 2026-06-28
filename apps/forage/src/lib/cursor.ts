interface CursorPayload {
  publishedAt: Date
  id: string
}

export function encodeCursor(cursor: CursorPayload): string {
  const payload = JSON.stringify({ publishedAt: cursor.publishedAt.toISOString(), id: cursor.id })
  return Buffer.from(payload).toString("base64url")
}

export function decodeCursor(raw: string): CursorPayload | null {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf-8")
    const parsed = JSON.parse(json)
    if (!parsed.publishedAt || !parsed.id) return null
    return { publishedAt: new Date(parsed.publishedAt), id: parsed.id }
  } catch {
    return null
  }
}
