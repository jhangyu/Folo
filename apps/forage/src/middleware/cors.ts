import { cors } from "hono/cors"

import { env } from "../env"

export const corsMiddleware = cors({
  origin: env.CORS_ORIGIN === "*" ? "*" : env.CORS_ORIGIN.split(",").map((o) => o.trim()),
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: [
    "Content-Type",
    "Authorization",
    "Cookie",
    "X-App-Platform",
    "X-App-Name",
    "X-App-Version",
    "X-App-Dev",
    "Cache-Control",
    "x-token",
    "folo-referral-code",
    "X-Client-Id",
    "X-Session-Id",
  ],
  exposeHeaders: ["Set-Cookie"],
  credentials: env.CORS_ORIGIN !== "*",
  maxAge: 60,
})
