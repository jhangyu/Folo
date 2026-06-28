import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// Helpers — build test Blobs with real magic bytes
// ---------------------------------------------------------------------------

function makeJpegBlob(sizeBytes?: number): Blob {
  // JPEG magic bytes: FF D8 FF E0
  const header = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ])
  const padding = sizeBytes
    ? new Uint8Array(Math.max(0, sizeBytes - header.length))
    : new Uint8Array(0)
  return new Blob([header, padding], { type: "image/jpeg" })
}

function makePngBlob(): Blob {
  // PNG magic bytes: 89 50 4E 47
  const header = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ])
  return new Blob([header], { type: "image/png" })
}

function makeSpoofedBlob(): Blob {
  // Claims image/jpeg but magic bytes are plain text
  const fakeContent = new TextEncoder().encode("This is not an image file")
  return new Blob([fakeContent], { type: "image/jpeg" })
}

function makeTextBlob(): Blob {
  return new Blob(["hello world"], { type: "text/plain" })
}

// ---------------------------------------------------------------------------
// POST /upload/avatar
// ---------------------------------------------------------------------------
describe("POST /upload/avatar", () => {
  it("happy path — valid JPEG image returns public URL", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", makeJpegBlob(), "avatar.jpg")
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("url")
    expect(typeof body.data.url).toBe("string")
    expect(body.data.url).toMatch(/\.jpg$/)
  })

  it("happy path — valid PNG image returns public URL", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", makePngBlob(), "avatar.png")
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("url")
    expect(body.data.url).toMatch(/\.png$/)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const formData = new FormData()
    formData.append("file", makeJpegBlob(), "avatar.jpg")
    const res = await makeRequest("POST", "/upload/avatar", {
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — non-multipart request returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // makeRequest with a plain object body (not FormData) sets content-type to application/json
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: { file: "not-a-file" },
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Request must be multipart/form-data" })
  })

  it("validation error — missing file field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    // No file appended
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Missing field: file (must be a Blob/File)" })
  })

  it("validation error — unsupported MIME type (text/plain) returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", makeTextBlob(), "file.txt")
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400 })
    expect(body.message).toMatch(/Unsupported file type/)
  })

  it("validation error — file exceeds 5 MB limit returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Build a blob with valid JPEG header but padded beyond 5 MB
    const OVER_5MB = 5 * 1024 * 1024 + 1
    const formData = new FormData()
    formData.append("file", makeJpegBlob(OVER_5MB), "large.jpg")
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "File too large. Max size: 5 MB" })
  })

  it("validation error — MIME type spoofed (image/jpeg declared but invalid magic bytes) returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", makeSpoofedBlob(), "spoof.jpg")
    const res = await makeRequest("POST", "/upload/avatar", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Invalid image file" })
  })
})

// ---------------------------------------------------------------------------
// POST /upload/chat-attachment
// ---------------------------------------------------------------------------
describe("POST /upload/chat-attachment", () => {
  it("happy path — valid image file returns public URL", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    formData.append("file", makeJpegBlob(), "attachment.jpg")
    const res = await makeRequest("POST", "/upload/chat-attachment", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(200)
    expect(body).toMatchObject({ code: 0 })
    expect(body.data).toHaveProperty("url")
    expect(typeof body.data.url).toBe("string")
    expect(body.data.url).toMatch(/\/uploads\/test-user-id-chat-\d+\.jpg$/)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    const formData = new FormData()
    formData.append("file", makeJpegBlob(), "attachment.jpg")
    const res = await makeRequest("POST", "/upload/chat-attachment", {
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(401)
    expect(body).toMatchObject({ code: 401 })
  })

  it("validation error — non-multipart request returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const res = await makeRequest("POST", "/upload/chat-attachment", {
      auth: true,
      body: { file: "not-a-file" },
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Request must be multipart/form-data" })
  })

  it("validation error — missing file field returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const formData = new FormData()
    // No file appended
    const res = await makeRequest("POST", "/upload/chat-attachment", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "Missing field: file (must be a Blob/File)" })
  })

  it("validation error — file exceeds size limit returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    // Build a blob with valid JPEG header but padded beyond 10 MB
    const OVER_10MB = 10 * 1024 * 1024 + 1
    const formData = new FormData()
    formData.append("file", makeJpegBlob(OVER_10MB), "large.jpg")
    const res = await makeRequest("POST", "/upload/chat-attachment", {
      auth: true,
      body: formData,
    })
    const body = await res.json().catch(() => null)
    expect(res.status).toBe(400)
    expect(body).toMatchObject({ code: 400, message: "File too large" })
  })
})
