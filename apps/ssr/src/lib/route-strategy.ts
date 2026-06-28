/**
 * ponytail: Self-hosted route strategy for dual-template serving.
 *
 * In self-hosted mode, the SSR server serves two different templates:
 * - SSR template (with meta-tag injection) for login/register/share pages
 * - Desktop web SPA template for all other routes (the main app)
 *
 * This module also overrides env injection to:
 * - Use VITE_EXTERNAL_API_URL (falls back to VITE_API_URL)
 * - Disable PostHog analytics (VITE_POSTHOG_KEY="disabled")
 * - Disable Sentry error tracking (VITE_SENTRY_DSN="")
 */
import { readFileSync } from "node:fs"

import { env } from "@follow/shared/env.ssr"
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"
import { parseHTML } from "linkedom"

/** Routes that should use the SSR template (login/register pages, share pages) */
const SSR_ROUTE_PREFIXES = ["/login", "/register", "/forget-password", "/reset-password", "/share/"]

/** Cache the desktop web index.html in memory after first read */
let _desktopWebTemplate: string | undefined
function getDesktopWebTemplate(): string | null {
  if (_desktopWebTemplate === undefined) {
    try {
      _desktopWebTemplate = readFileSync("./dist/dist-external/web/index.html", "utf-8")
    } catch {
      _desktopWebTemplate = ""
    }
  }
  return _desktopWebTemplate || null
}

/** Build the env injection script content for self-hosted mode */
function buildEnvScript(): string {
  return `function injectEnv(env2) {
    for (const key in env2) {
      if (env2[key] === void 0) continue;
      globalThis["__followEnv"] ??= {};
      globalThis["__followEnv"][key] = env2[key];
    }
  }
injectEnv({"VITE_API_URL":"${process.env.VITE_EXTERNAL_API_URL || env.VITE_API_URL}","VITE_WEB_URL":"${env.VITE_WEB_URL}","VITE_SELF_HOSTED":"${process.env.VITE_SELF_HOSTED || ""}","VITE_POSTHOG_KEY":"disabled","VITE_POSTHOG_HOST":"http://localhost:0","VITE_SENTRY_DSN":""})`
}

/** Strip Google Analytics / gtag scripts from the document (self-hosted: no external analytics) */
function stripAnalyticsScripts(document: Document): void {
  const scripts = document.querySelectorAll("script")
  for (const script of scripts) {
    const src = script.getAttribute("src") ?? ""
    const text = script.textContent ?? ""
    if (
      src.includes("googletagmanager.com") ||
      text.includes("googletagmanager.com") ||
      /\bgtag\s*\(/.test(text)
    ) {
      script.remove()
    }
  }
}

/**
 * Self-hosted production handler that splits routes into SSR vs desktop web SPA.
 *
 * @param safeInjectMetaToTemplate - the upstream meta injection function, passed in
 *   to avoid duplicating that logic or importing internal modules.
 */
export function createSelfHostedProdHandler(
  app: FastifyInstance,
  safeInjectMetaToTemplate: (
    document: Document,
    req: FastifyRequest,
    res: FastifyReply,
  ) => Promise<Document>,
) {
  app.get("*", async (req, reply) => {
    const { pathname } = new URL(req.originalUrl, "http://localhost")
    const isSSRRoute = SSR_ROUTE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix),
    )

    const scriptContent = buildEnvScript()

    if (isSSRRoute) {
      // Use the SSR template with meta-tag injection for login/register/share routes
      // @ts-ignore
      const template = await import("../../.generated/index.template").then((m) => m.default)
      const { document } = parseHTML(template)
      await safeInjectMetaToTemplate(document, req, reply)
      stripAnalyticsScripts(document)

      const $script = document.createElement("script")
      $script.innerHTML = scriptContent
      document.head.prepend($script)

      reply.type("text/html")
      const { minify } = await import("html-minifier-terser")
      reply.send(
        await minify(document.toString(), {
          removeComments: true,
          html5: true,
          minifyJS: true,
          minifyCSS: true,
          removeTagWhitespace: true,
          collapseWhitespace: true,
          collapseBooleanAttributes: true,
          collapseInlineTagWhitespace: true,
        }),
      )
    } else {
      // Serve the desktop web SPA for all other routes (main app)
      const webTemplate = getDesktopWebTemplate()
      if (!webTemplate) {
        reply.code(404).send("Desktop web build not found")
        return
      }
      const { document } = parseHTML(webTemplate)
      stripAnalyticsScripts(document)
      const $script = document.createElement("script")
      $script.innerHTML = scriptContent
      document.head.prepend($script)

      reply.type("text/html")
      reply.send(document.toString())
    }
  })
}
