import { build } from "esbuild"

await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  platform: "node",
  target: "node26",
  format: "esm",
  outfile: "dist/forage.bundle.js",
  external: ["pg-native"],
  sourcemap: true,
  minify: false,
  banner: {
    js: "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
  },
})

console.info("Bundle built: dist/forage.bundle.js")
