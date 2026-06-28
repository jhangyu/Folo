import { mkdir, unlink, writeFile } from "node:fs/promises"

import { Hono } from "hono"
import { join } from "pathe"

import type { AuthVariables } from "../middleware"
import { requireAuth } from "../middleware"

/**
 * Upload routes
 *
 * POST /upload/avatar  — upload avatar image (multipart/form-data)
 *
 * API spec reference: section 2 & 18 (File Upload)
 *
 * Stub implementation: saves file to local `./uploads/` directory.
 * TODO: replace local filesystem storage with S3/R2 or CDN upload.
 */
const app = new Hono<{ Variables: AuthVariables }>()

app.use("/*", requireAuth)

/** Accepted MIME types for avatar upload */
const AVATAR_ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"])

/** Max avatar file size: 5 MB */
const AVATAR_MAX_BYTES = 5 * 1024 * 1024

// ---------------------------------------------------------------------------
// POST /upload/avatar
// ---------------------------------------------------------------------------

app.post("/avatar", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  // Parse multipart form-data
  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch {
    return c.json({ code: 400, message: "Request must be multipart/form-data" }, 400)
  }

  const fileEntry = formData.get("file")
  if (!fileEntry || typeof fileEntry === "string") {
    return c.json({ code: 400, message: "Missing field: file (must be a Blob/File)" }, 400)
  }

  // fileEntry is a Blob / File
  const blob = fileEntry as Blob

  // Validate MIME type (Content-Type header check)
  if (!AVATAR_ALLOWED_TYPES.has(blob.type)) {
    return c.json(
      { code: 400, message: `Unsupported file type: ${blob.type}. Accepted: jpeg, png, gif, webp` },
      400,
    )
  }

  // Validate file size
  if (blob.size > AVATAR_MAX_BYTES) {
    return c.json(
      { code: 400, message: `File too large. Max size: ${AVATAR_MAX_BYTES / 1024 / 1024} MB` },
      400,
    )
  }

  // Validate magic bytes — guard against MIME type spoofing
  const buf = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  const isGif = buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46
  const isWebp = buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  if (!isJpeg && !isPng && !isGif && !isWebp) {
    return c.json({ code: 400, message: "Invalid image file" }, 400)
  }

  // TODO: replace with cloud storage upload (S3 / R2 / CDN)
  // const url = await uploadToStorage(blob, `avatars/${userId}`)

  // Stub: save to local filesystem under ./uploads/
  const mimeExt = blob.type.split("/")[1] ?? "jpg"
  const ext = mimeExt === "jpeg" ? "jpg" : mimeExt
  const filename = `${userId}-avatar.${ext}`
  const uploadsDir = join(process.cwd(), "data", "uploads")
  const filePath = join(uploadsDir, filename)

  await mkdir(uploadsDir, { recursive: true })

  // Clean up old avatar files with different extensions
  for (const oldExt of ["jpg", "png", "gif", "webp"]) {
    if (oldExt !== ext) {
      const oldPath = join(uploadsDir, `${userId}-avatar.${oldExt}`)
      await unlink(oldPath).catch(() => {})
    }
  }

  const arrayBuffer = await blob.arrayBuffer()
  await writeFile(filePath, Buffer.from(arrayBuffer))

  // Return public URL (TODO: use CDN base URL in production)
  const url = `/uploads/${filename}`

  // SDK expects flat shape: { code: 0, url } — no `data` wrapper
  return c.json({ code: 0, url })
})

/** Returns true when the MIME type is accepted for chat attachments */
function isChatAttachmentAllowed(mimeType: string): boolean {
  return (
    mimeType.startsWith("image/") ||
    mimeType === "application/pdf" ||
    mimeType === "text/plain" ||
    mimeType.startsWith("audio/") ||
    mimeType.startsWith("video/")
  )
}

/** Max chat attachment file size: 10 MB */
const CHAT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024

/** Map select MIME subtypes to normalised file extensions */
const MIME_EXT_MAP: Record<string, string> = {
  jpeg: "jpg",
  plain: "txt",
}

// ---------------------------------------------------------------------------
// POST /upload/chat-attachment
// ---------------------------------------------------------------------------

app.post("/chat-attachment", async (c) => {
  const session = c.get("session")!
  const userId = session.user.id

  // Parse multipart form-data
  let formData: FormData
  try {
    formData = await c.req.formData()
  } catch {
    return c.json({ code: 400, message: "Request must be multipart/form-data" }, 400)
  }

  const fileEntry = formData.get("file")
  if (!fileEntry || typeof fileEntry === "string") {
    return c.json({ code: 400, message: "Missing field: file (must be a Blob/File)" }, 400)
  }

  // fileEntry is a Blob / File
  const blob = fileEntry as Blob

  // Validate MIME type
  if (!isChatAttachmentAllowed(blob.type)) {
    return c.json({ code: 400, message: "Unsupported file type" }, 400)
  }

  // Validate file size
  if (blob.size > CHAT_ATTACHMENT_MAX_BYTES) {
    return c.json({ code: 400, message: "File too large" }, 400)
  }

  // TODO: replace with cloud storage upload (S3 / R2 / CDN)

  // Stub: save to local filesystem under ./uploads/
  const rawSubtype = blob.type.split("/")[1] ?? "bin"
  const safeSubtype = rawSubtype.replaceAll(/[^a-z0-9]/gi, "")
  if (!safeSubtype) {
    return c.json({ code: 400, message: "Unsupported file type" }, 400)
  }
  const ext = MIME_EXT_MAP[safeSubtype] ?? safeSubtype
  const filename = `${userId}-chat-${Date.now()}.${ext}`
  const uploadsDir = join(process.cwd(), "data", "uploads")
  const filePath = join(uploadsDir, filename)

  await mkdir(uploadsDir, { recursive: true })

  const arrayBuffer = await blob.arrayBuffer()
  await writeFile(filePath, Buffer.from(arrayBuffer))

  // Return public URL (TODO: use CDN base URL in production)
  const url = `/uploads/${filename}`

  // SDK expects: { code: 0, data: { url, filename, mimeType, size } }
  return c.json({ code: 0, data: { url, filename, mimeType: blob.type, size: blob.size } })
})

export const uploadRoute = app
