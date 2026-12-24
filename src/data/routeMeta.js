// Per-route page metadata: title, description and thumbnail for every page.
// Derived from the card data, so a tool that has a card needs nothing added
// here. Read by src/components/RouteMeta.jsx (browser tab title) and by
// scripts/postbuild.mjs (the per-route HTML files, link-preview images and
// sitemap written after `vite build`).
import { WC_SECTIONS } from './weatherClimateTools.js'
import { ES_SECTIONS } from './earthSpaceTools.js'

export const SITE_NAME = 'ContextClimate'
export const SITE_URL = 'https://contextclimate.io'
export const SITE_DESCRIPTION =
  'Weather and climate in context, and the Earth and space science behind it. Interactive tools for observing and analyzing weather and climate data, and for learning NY State Earth & Space Science.'

// Pages that are not tool cards. `index: false` keeps a page out of the
// sitemap and marks it noindex.
const PAGES = {
  '/': { title: null, description: SITE_DESCRIPTION },
  '/weatherandclimate': {
    title: 'Weather & Climate',
    description: 'Live maps, climatology heatmaps, records and long-term climate data for US stations and the globe.',
  },
  '/earthandspace': {
    title: 'Earth & Space',
    description: 'Interactive tools for students and teachers of NY State Earth & Space Science, including explorable versions of the 2026 Reference Tables.',
  },
  '/teachers': {
    title: 'For Teachers',
    description: 'How ContextClimate tools line up with the NY State Earth & Space Science course.',
  },
  '/links': { title: 'Links', description: SITE_DESCRIPTION, index: false },
}

const cardsOf = (sections) =>
  sections.flatMap((s) => [
    ...(s.cards || []),
    ...(s.subgroups || []).flatMap((g) => g.cards || []),
  ])

function build() {
  const meta = {}
  const add = (cards, hub) => {
    // Cards whose link is the bare route win over cards that deep-link into
    // the same tool with a query (e.g. /ESSRT_18?step=build).
    const ordered = [...cards].sort((a, b) => String(a.to).includes('?') - String(b.to).includes('?'))
    for (const c of ordered) {
      if (!c.to || /^https?:/.test(c.to)) continue
      const path = c.to.split('?')[0]
      if (meta[path]) continue
      meta[path] = { title: c.title, description: c.description, thumb: c.thumb || null, hub }
    }
  }
  add(cardsOf(WC_SECTIONS), 'Weather & Climate')
  add(cardsOf(ES_SECTIONS), 'Earth & Space')
  for (const [path, m] of Object.entries(PAGES)) meta[path] = { thumb: null, hub: null, ...m }
  return meta
}

export const ROUTE_META = build()

export function pageTitle(path) {
  const m = ROUTE_META[path.length > 1 ? path.replace(/\/+$/, '') : path]
  return m && m.title ? `${m.title} — ${SITE_NAME}` : SITE_NAME
}
