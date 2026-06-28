/**
 * Post-build esbuild bundler for the SSR server.
 *
 * Takes apps/ssr/dist/server/index.mjs (tsdown output with external npm deps)
 * and produces apps/ssr/dist/server/index.bundled.mjs — a single-file bundle
 * where only native / WASM packages remain external, so the runner image only
 * needs to `npm install` those few packages.
 *
 * Run from repo root:
 *   node docker/ssr-esbuild-server.mjs
 */

import path from "node:path"
import { fileURLToPath } from "node:url"

import { build } from "esbuild"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
// When invoked from Docker builder (WORKDIR=/app): __dirname = /app/docker
const repoRoot = path.resolve(__dirname, "..")
const ssrDist = path.join(repoRoot, "apps", "ssr", "dist", "server")
const input = path.join(ssrDist, "index.mjs")
const output = path.join(ssrDist, "index.bundled.mjs")

console.info(`[ssr-bundle] ${input}`)
console.info(`[ssr-bundle] → ${output}`)

await build({
  entryPoints: [input],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: output,

  // Packages that CANNOT be bundled:
  //   @resvg/resvg-js  — loads a .node native addon at runtime
  //   satori           — ships a WASM binary that must be read from disk
  // Everything else (fastify, linkedom, react, xss, zod, dayjs, …) is bundled.
  external: ["@resvg/resvg-js", "satori"],

  // CJS deps (fastify, find-my-way) use require("node:assert") etc.
  // Provide a real require() so esbuild's CJS shim doesn't throw.
  // Use _cjsReq to avoid collision with tsdown's own createRequire import.
  banner: {
    js: "import { createRequire as _cjsReq } from 'module'; const require = _cjsReq(import.meta.url);",
  },

  // import.meta.env is Vite-only; Node.js leaves it undefined.
  // Replace individual Vite env refs — SSR uses process.env at runtime.
  define: {
    "import.meta.env.VITE_SELF_HOSTED": "undefined",
    "import.meta.env.VITE_AI_ENABLED": "undefined",
    "import.meta.env.DEV": "false",
    "import.meta.env.PROD": "true",
  },

  // Binary asset loaders so font files from @fontsource/sn-pro and kose-font
  // are inlined as base64 data-URIs rather than causing resolution errors.
  loader: {
    ".woff": "dataurl",
    ".woff2": "dataurl",
    ".ttf": "dataurl",
    ".otf": "dataurl",
    ".eot": "dataurl",
    // Discard any stray native-addon requires that slip through (safety-net).
    ".node": "empty",
  },

  treeShaking: true,
  minify: false,
})

console.info("[ssr-bundle] Done.")
