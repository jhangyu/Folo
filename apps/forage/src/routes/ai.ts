import { Hono } from "hono"

const aiApp = new Hono()

const AI_UNAVAILABLE = {
  code: 501,
  message: "AI features are not available in self-hosted mode",
} as const

// POST /ai/chat
aiApp.post("/chat", (c) => c.json(AI_UNAVAILABLE, 501))

// GET /ai/summary
aiApp.get("/summary", (c) => c.json(AI_UNAVAILABLE, 501))

// POST /ai/translation/batch
aiApp.post("/translation/batch", (c) => c.json(AI_UNAVAILABLE, 501))

// POST /ai/summary-title
aiApp.post("/summary-title", (c) => c.json(AI_UNAVAILABLE, 501))

// GET /ai/chat/config
aiApp.get("/chat/config", (c) => c.json(AI_UNAVAILABLE, 501))

export const aiRoute = aiApp
