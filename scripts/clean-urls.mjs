// Shared by vite.config.js and scripts/postbuild.mjs.
//
// The site uses plain addresses (/record-watch). On GitHub Pages a request
// for /record-watch is answered with record-watch.html if that file exists,
// and many tools are stored under exactly that name, so the bare tool would
// be served with no site header. The build therefore:
//   1. renames each such tool to <name>.tool.html in dist/ only
//      (public/ keeps its file names), and
//   2. points the page wrappers at the renamed file (toolRenamePlugin).
// scripts/postbuild.mjs then writes the site page to <name>.html.
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')

// Every <Route> in src/App.jsx: [{ path, redirectTo }]
export function readRoutes() {
  const app = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8')
    .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  const routes = []
  for (const m of app.matchAll(/<Route\s+path="([^"]+)"\s+element=\{<(\w+)([^>]*?)\/>\}/g)) {
    if (m[1] === '*') continue
    const to = m[2] === 'Navigate' ? (m[3].match(/to="([^"]+)"/) || [])[1] : null
    routes.push({ path: m[1], redirectTo: to || null })
  }
  return routes
}

// Tool files whose name equals a route: ['record-watch', 'ESSRT_18', …]
export function collidingTools(dir = path.join(ROOT, 'public')) {
  return readRoutes()
    .map((r) => r.path.slice(1))
    .filter((p) => p && fs.existsSync(path.join(dir, p + '.html')))
    .filter((p, i, a) => a.indexOf(p) === i)
}

// Build only: rewrite "record-watch.html" to "record-watch.tool.html" in the
// app's own source, so the page wrappers load the renamed tool file.
export function toolRenamePlugin() {
  let re = null
  return {
    name: 'cc-tool-rename',
    apply: 'build',
    buildStart() {
      const names = collidingTools().map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      re = names.length ? new RegExp(`(?<![\\w.-])(${names.join('|')})\\.html`, 'g') : null
    },
    transform(code, id) {
      if (!re || !id.includes('/src/') || id.includes('/node_modules/')) return null
      if (!/\.(jsx?|tsx?)$/.test(id.split('?')[0])) return null
      const out = code.replace(re, '$1.tool.html')
      return out === code ? null : { code: out, map: null }
    },
  }
}
