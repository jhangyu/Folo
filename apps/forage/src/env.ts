import "dotenv/config"

import { z } from "zod"

const httpUrlSchema = z
  .string()
  .url("BETTER_AUTH_URL must be a valid URL")
  .refine((url) => {
    try {
      const { protocol } = new URL(url)
      return protocol === "http:" || protocol === "https:"
    } catch {
      return false
    }
  }, "BETTER_AUTH_URL must use http:// or https://")

const booleanEnvSchema = z.preprocess((value) => {
  if (typeof value !== "string") return value

  const normalized = value.trim().toLowerCase()
  if (["true", "1", "yes", "on"].includes(normalized)) return true
  if (["false", "0", "no", "off", ""].includes(normalized)) return false

  return value
}, z.boolean())

const envSchema = z
  .object({
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    REDIS_URL: z.string().optional(),
    REDIS_PASSWORD: z.string().optional(),
    PORT: z.coerce.number().int().positive().default(3000),
    BETTER_AUTH_URL: httpUrlSchema.optional(),
    AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
    CORS_ORIGIN: z.string().min(1, "CORS_ORIGIN must be set"),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    DB_POOL_MAX: z.coerce.number().int().positive().default(20),
    REQUIRE_EMAIL_VERIFICATION: booleanEnvSchema.default(false),
    TRUSTED_PROXY_IPS: z
      .string()
      .default("")
      .transform((s) => (s ? s.split(",").map((ip) => ip.trim()) : [])),
    RESEND_API_KEY: z.string().optional(),
    RSSHUB_API_URL: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.BETTER_AUTH_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "BETTER_AUTH_URL is required in production",
        path: ["BETTER_AUTH_URL"],
      })
    }
  })
  .transform((env) => ({
    ...env,
    BETTER_AUTH_URL: env.BETTER_AUTH_URL ?? `http://localhost:${env.PORT}`,
  }))

export type EnvVars = z.infer<typeof envSchema>

const result = envSchema.safeParse(process.env)

if (!result.success) {
  const errors = result.error.flatten().fieldErrors
  const messages = Object.entries(errors)
    .map(([key, msgs]) => `  ${key}: ${msgs?.join(", ")}`)
    .join("\n")
  throw new Error(`❌ Invalid environment variables:\n${messages}`)
}

// biome-ignore lint: narrowed above
export const env: EnvVars = result.data!
