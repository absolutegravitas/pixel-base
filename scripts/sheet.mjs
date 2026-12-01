// Builds the character sprite sheet (src/sheet.ts) into one HTML file: node scripts/sheet.mjs <out.html>
import { build } from 'esbuild'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = process.argv[2]
if (!out) throw new Error('usage: node scripts/sheet.mjs <out.html>')
const r = await build({ entryPoints: [resolve(root, 'src/sheet.ts')], bundle: true, write: false, format: 'iife', target: 'es2020', logLevel: 'silent' })
writeFileSync(out, `<!doctype html><meta charset="utf-8"><body><script>${r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`)
