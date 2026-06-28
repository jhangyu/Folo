import type { Context } from "hono"
import { HTTPException } from "hono/http-exception"

export function errorHandler(err: Error, c: Context) {
  if (err instanceof HTTPException) {
    return c.json(
      {
        error: err.message,
        status: err.status,
      },
      err.status,
    )
  }

  // Zod validation errors surface as generic errors with a specific shape
  if (err.name === "ZodError") {
    return c.json(
      {
        error: "Validation error",
        details: JSON.parse(err.message),
        status: 400,
      },
      400,
    )
  }

  console.error("[Server Error]", err)

  return c.json(
    {
      error: "Internal Server Error",
      message:
        process.env["NODE_ENV"] === "development" ? err.message : "An unexpected error occurred",
      status: 500,
    },
    500,
  )
}

export function notFoundHandler(c: Context) {
  return c.json(
    {
      error: "Not Found",
      message: `Route ${c.req.method} ${c.req.path} not found`,
      status: 404,
    },
    404,
  )
}
