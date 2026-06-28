import { Hono } from "hono"

const aiTaskApp = new Hono()

const AI_TASK_UNAVAILABLE = {
  code: 501,
  message: "AI task features are not available in self-hosted mode",
} as const

// GET /ai-tasks (list)
aiTaskApp.get("/", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

// GET /ai-tasks/:id (get)
aiTaskApp.get("/:id", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

// POST /ai-tasks (create)
aiTaskApp.post("/", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

// PUT /ai-tasks/:id (update)
aiTaskApp.put("/:id", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

// DELETE /ai-tasks/:id (delete)
aiTaskApp.delete("/:id", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

// POST /ai-tasks/:id/test-run
aiTaskApp.post("/:id/test-run", (c) => c.json(AI_TASK_UNAVAILABLE, 501))

export const aiTaskRoute = aiTaskApp
