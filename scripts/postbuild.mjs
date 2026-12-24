// Runs after `vite build` (see package.json). Turns the single-page build in
// dist/ into one that works with plain addresses on GitHub Pages:
//   • renames tool files that share a name with a route (see clean-urls.mjs)
//   • writes one HTML file per route, each with its own title, description,
//     canonical address and link-preview image
//   • draws the 1200×630 link-preview images into dist/og/
//   • writes 404.html, sitemap.xml and robots.txt
// It stops the build with an error if anything it expects is missing.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'
import { build as esbuild } from 'esbuild'
import sharp from 'sharp'
import opentype from 'opentype.js'
import { readRoutes, collidingTools } from './clean-urls.mjs'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DIST = path.join(ROOT, 'dist')
const fail = (msg) => { console.error(`postbuild: ${msg}`); process.exit(1) }

// ── Route metadata (bundled, because the data files import JSON) ─────────────
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cc-meta-')), 'routeMeta.mjs')
await esbuild({ entryPoints: [path.join(ROOT, 'src/data/routeMeta.js')], bundle: true, format: 'esm', platform: 'node', outfile: tmp, logLevel: 'silent' })
const { ROUTE_META, SITE_NAME, SITE_URL, SITE_DESCRIPTION, pageTitle } = await import(pathToFileURL(tmp).href)

const routes = readRoutes()
if (routes.length < 50) fail(`only ${routes.length} routes read from src/App.jsx`)
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')

// ── 1. Rename tools that share a name with a route ───────────────────────────
const renamed = collidingTools(DIST)
for (const name of renamed) {
  const from = path.join(DIST, name + '.html'), to = path.join(DIST, name + '.tool.html')
  let html = fs.readFileSync(from, 'utf8')
  if (!/<link[^>]+rel=["']canonical["']/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n<link rel="canonical" href="${SITE_URL}/${name}">`)
  }
  fs.writeFileSync(to, html)
  fs.rmSync(from)
}
// The app bundle must point at the renamed files, and at none of the old names.
const bundle = fs.readdirSync(path.join(DIST, 'assets')).filter((f) => f.endsWith('.js'))
  .map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('\n')
for (const name of renamed) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (new RegExp(`(?<![\\w.-])${esc}\\.html`).test(bundle)) fail(`app bundle still loads ${name}.html (expected ${name}.tool.html)`)
}

// ── 2. Link-preview images ───────────────────────────────────────────────────
const W = 1200, H = 630
const C = { bg: '#1E2320', surface: '#262B27', border: '#454A44', text: '#E8E4D9', muted: '#A6A499' }
const HUB_COLOR = { 'Weather & Climate': '#6FA3F5', 'Earth & Space': '#B78F36' }
const loadFont = (f) => { const b = fs.readFileSync(path.join(ROOT, 'scripts/fonts', f)); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }
const zilla = loadFont('ZillaSlab-SemiBold.ttf')
const courier = loadFont('CourierPrime-Regular.ttf')
const wordmark = fs.readFileSync(path.join(ROOT, 'public/brand/contextclimate-wordmark-flat-dark.svg'), 'utf8')
  .replace(/<\?xml[^>]*>/, '')

function wrap(font, text, size, maxW) {
  const lines = []; let line = ''
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && font.getAdvanceWidth(next, size) > maxW) { lines.push(line); line = word } else line = next
  }
  if (line) lines.push(line)
  return lines
}
const textPath = (font, text, x, y, size, fill, tracking = 0) =>
  `<path fill="${fill}" d="${font.getPath(text, x, y, size, { letterSpacing: tracking }).toPathData(2)}"/>`

async function drawPreview(meta, outFile) {
  const TX = 36, TY = 51, TW = 792, TH = 528           // thumbnail box (3:2, shown whole)
  const RX = 864, RW = W - RX - 36                      // right-hand text column
  const thumbFile = path.join(DIST, meta.thumb.replace(/^\//, ''))
  if (!fs.existsSync(thumbFile)) fail(`thumbnail missing for "${meta.title}": ${meta.thumb}`)
  const thumb = await sharp(thumbFile).resize(TW, TH, { fit: 'contain', background: C.surface }).png().toBuffer()

  let size = 50, lines
  for (; size >= 30; size -= 2) {
    lines = wrap(zilla, meta.title, size, RW)
    if (lines.length <= 5 && lines.every((l) => zilla.getAdvanceWidth(l, size) <= RW)) break
  }
  const lead = Math.round(size * 1.14)
  const hubY = TY + 22
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">`
  svg += `<rect width="${W}" height="${H}" fill="${C.bg}"/>`
  svg += `<rect x="${TX - 1}" y="${TY - 1}" width="${TW + 2}" height="${TH + 2}" fill="none" stroke="${C.border}" stroke-width="2"/>`
  if (meta.hub) {
    const col = HUB_COLOR[meta.hub] || C.muted
    svg += `<rect x="${RX}" y="${TY}" width="44" height="4" fill="${col}"/>`
    svg += textPath(courier, meta.hub.toUpperCase(), RX, hubY + 26, 19, col, 0.06)
  }
  lines.forEach((l, i) => { svg += textPath(zilla, l, RX, hubY + 86 + i * lead, size, C.text) })
  const wmW = RW, wmH = Math.round(wmW * 101 / 726.3)
  svg += `<svg x="${RX}" y="${TY + TH - wmH}" width="${wmW}" height="${wmH}" viewBox="-4 -75 726.3 101">${wordmark.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</svg>`
  svg += `</svg>`
  await sharp(Buffer.from(svg)).composite([{ input: thumb, left: TX, top: TY }]).jpeg({ quality: 88, mozjpeg: true }).toFile(outFile)
}

fs.mkdirSync(path.join(DIST, 'og'), { recursive: true })
const ogFor = {}
const withThumb = Object.entries(ROUTE_META).filter(([, m]) => m.thumb)
for (let i = 0; i < withThumb.length; i += 8) {
  await Promise.all(withThumb.slice(i, i + 8).map(async ([p, m]) => {
    const slug = p.slice(1).replace(/\//g, '_')
    await drawPreview(m, path.join(DIST, 'og', slug + '.jpg'))
    ogFor[p] = `${SITE_URL}/og/${slug}.jpg`
  }))
}

// ── 3. One HTML file per route ───────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function swap(html, re, value) {
  if (!re.test(html)) fail(`index.html is missing a tag the page writer expects: ${re}`)
  return html.replace(re, value)
}
function pageHtml(p, meta, { noindex = false } = {}) {
  const url = SITE_URL + (p === '/' ? '/' : p)
  const title = pageTitle(p)
  const desc = (meta && meta.description) || SITE_DESCRIPTION
  const img = ogFor[p] || `${SITE_URL}/social-preview.png`
  const alt = ogFor[p] ? `${meta.title}, a ${SITE_NAME} tool` : `${SITE_NAME} logo: the wordmark on a sundial plaza`
  let h = template
  h = swap(h, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
  h = swap(h, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
  h = swap(h, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(meta && meta.title ? meta.title : SITE_NAME)}" />`)
  h = swap(h, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
  h = swap(h, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`)
  h = swap(h, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />${noindex ? '\n    <meta name="robots" content="noindex" />' : ''}`)
  h = swap(h, /<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${img}" />`)
  h = swap(h, /<meta property="og:image:alt" content="[^"]*" \/>/, `<meta property="og:image:alt" content="${esc(alt)}" />`)
  h = swap(h, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(meta && meta.title ? meta.title : SITE_NAME)}" />`)
  h = swap(h, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(desc)}" />`)
  h = swap(h, /<meta name="twitter:image" content="[^"]*" \/>/, `<meta name="twitter:image" content="${img}" />`)
  return h
}

const sitemap = []
let written = 0
for (const r of routes) {
  // A redirecting route gets the page of the place it redirects to.
  const target = r.redirectTo ? r.redirectTo.split('?')[0] : r.path
  const meta = ROUTE_META[target]
  const listed = !!meta && meta.index !== false && !r.redirectTo
  const html = pageHtml(target, meta, { noindex: !listed && !r.redirectTo })
  if (r.path === '/') { fs.writeFileSync(path.join(DIST, 'index.html'), html); sitemap.push('/'); continue }
  const file = path.join(DIST, r.path.slice(1) + '.html')
  if (fs.existsSync(file)) fail(`cannot write the page for ${r.path}: ${path.relative(DIST, file)} already exists`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, html)
  written++
  if (listed) sitemap.push(r.path)
}
// A folder holding its own index.html would be served in place of <route>.html.
for (const r of routes) {
  const dir = path.join(DIST, r.path.slice(1))
  if (r.path !== '/' && fs.existsSync(path.join(dir, 'index.html'))) fail(`${r.path}/index.html exists and would shadow the page for ${r.path}`)
}

// ── 4. 404, sitemap, robots ──────────────────────────────────────────────────
fs.writeFileSync(path.join(DIST, '404.html'), pageHtml('/', ROUTE_META['/'], { noindex: true }))
const today = new Date().toISOString().slice(0, 10)
fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  sitemap.map((p) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${today}</lastmod></url>`).join('\n') + `\n</urlset>\n`)
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`)

console.log(`postbuild: ${written + 1} pages, ${Object.keys(ogFor).length} preview images, ${renamed.length} tools renamed, ${sitemap.length} sitemap entries`)
