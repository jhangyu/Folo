/**
 * ponytail: Static file serving for self-hosted desktop web SPA.
 *
 * Sets up two sirv instances:
 * 1. Serves SSR static assets from ./dist
 * 2. Serves desktop web SPA assets from ./dist/dist-external/web,
 *    but skips index.html so the globalRoute handler can inject runtime env vars.
 */
import type { FastifyInstance } from "fastify"

export async function registerSpaServing(app: FastifyInstance) {
  // Serve SSR build assets (JS/CSS chunks, images, etc.)
  // ponytail: deny /server/ and /.generated/ to avoid exposing server source
  const sirvDist = (await import("sirv")).default("./dist")
  app.use((req: any, res: any, next: any) => {
    const pathname = ((req.url as string) || "/").split("?")[0] ?? "/"
    if (pathname.startsWith("/server/") || pathname.startsWith("/.generated/")) {
      return next()
    }
    return sirvDist(req, res, next)
  })

  // Serve desktop web SPA assets, but skip index.html so the
  // globalRoute handler can inject runtime env vars (VITE_API_URL etc.).
  // Without this skip, sirv intercepts GET / and serves index.html as a static file,
  // bypassing env injection — the SPA falls back to build-time defaults.
  const sirvWeb = (await import("sirv")).default("./dist/dist-external/web")
  app.use((req: any, res: any, next: any) => {
    const pathname = ((req.url as string) || "/").split("?")[0] ?? "/"
    if (pathname === "/" || pathname === "/index.html") {
      return next()
    }
    return sirvWeb(req, res, next)
  })
}
