import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for file upload endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Sections 2 & 18
 * Route: /upload (apps/forage/src/routes/upload.ts)
 *
 * POST /upload/avatar accepts multipart/form-data with a `file` field.
 * Accepted MIME types: image/jpeg, image/png, image/gif, image/webp
 * Max file size: 5 MB
 * Magic-byte validation is performed to guard against MIME spoofing.
 */
export const uploadSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // POST /upload/avatar
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/upload/avatar",
    description: "Upload avatar image (multipart/form-data, field: file)",
    cases: [
      {
        name: "happy path — valid JPEG image returns public URL",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<valid JPEG Blob>", // image/jpeg, < 5 MB, valid magic bytes
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            url: "/uploads/<userId>-<timestamp>.jpg",
          },
        },
      },
      {
        name: "happy path — valid PNG image returns public URL",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<valid PNG Blob>", // image/png, < 5 MB, valid magic bytes
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            url: "/uploads/<userId>-<timestamp>.png",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<valid JPEG Blob>",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — non-multipart request returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "application/json" },
          body: { file: "not-a-file" },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Request must be multipart/form-data",
        },
      },
      {
        name: "validation error — missing file field returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {}, // no file field
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Missing field: file (must be a Blob/File)",
        },
      },
      {
        name: "validation error — unsupported MIME type (text/plain) returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<text/plain Blob>",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Unsupported file type: text/plain. Accepted: jpeg, png, gif, webp",
        },
      },
      {
        name: "validation error — file exceeds 5 MB limit returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<image/jpeg Blob > 5 MB>",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "File too large. Max size: 5 MB",
        },
      },
      {
        name: "validation error — MIME type spoofed (image/jpeg declared but invalid magic bytes) returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<Blob with image/jpeg MIME but non-image magic bytes>",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid image file",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // POST /upload/chat-attachment
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/upload/chat-attachment",
    description: "Upload a file attachment for AI chat (multipart/form-data, field: file)",
    cases: [
      {
        name: "happy path — valid image file returns public URL",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<valid image Blob>", // e.g. image/jpeg, < 5 MB
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            url: "/uploads/<userId>-<timestamp>.<ext>",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<valid image Blob>",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — non-multipart request returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "application/json" },
          body: { file: "not-a-file" },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Request must be multipart/form-data",
        },
      },
      {
        name: "validation error — missing file field returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {}, // no file field
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Missing field: file (must be a Blob/File)",
        },
      },
      {
        name: "validation error — file exceeds size limit returns 400",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<Blob exceeding size limit>",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "File too large",
        },
      },
    ],
  },
]
