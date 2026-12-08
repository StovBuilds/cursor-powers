// Builds dist/: one minified file per cursor, an all-in-one bundle, and an ES module.
// node tools/build.mjs   (needs esbuild: npx esbuild, or set ESBUILD=/path/to/esbuild)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ESBUILD = process.env.ESBUILD || 'esbuild'
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const FX = [['web-slinger', 'webSlinger'], ['lightning', 'lightning'], ['frost', 'frost']]
const minify = src => execFileSync(ESBUILD, ['--minify', '--target=es2017', '--legal-comments=inline'], { input: src }).toString()

mkdirSync(join(ROOT, 'dist'), { recursive: true })
const sizes = {}
const srcs = []
for (const [id] of FX) {
  const src = readFileSync(join(ROOT, 'src', `${id}.js`), 'utf8')
  srcs.push(src)
  const min = minify(src)
  writeFileSync(join(ROOT, 'dist', `${id}.min.js`), min)
  sizes[`${id}.min.js`] = { bytes: min.length, gzip: gzipSync(min, { level: 9 }).length }
}
const banner = `/*! Cursor Powers v${pkg.version} | Web Slinger, Lightning, Frost | MIT | https://github.com/StovBuilds/cursor-powers */\n`
const all = minify(srcs.join('\n'))
writeFileSync(join(ROOT, 'dist', 'cursor-powers.min.js'), banner + all)
sizes['cursor-powers.min.js'] = { bytes: all.length, gzip: gzipSync(all, { level: 9 }).length }

// ES module: same code, then named exports. Importing is safe during SSR; call the functions in the browser.
const esm = banner + all + '\nconst P = (typeof window !== "undefined" ? window : globalThis).CursorPowers;\n' +
  FX.map(([, fn]) => `export const ${fn} = P.${fn};`).join('\n') + '\nexport default P;\n'
writeFileSync(join(ROOT, 'dist', 'cursor-powers.mjs'), esm)
writeFileSync(join(ROOT, 'dist', 'sizes.json'), JSON.stringify(sizes, null, 2) + '\n')
console.log(sizes)
