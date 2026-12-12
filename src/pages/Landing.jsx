import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ToolCard from '../components/ToolCard'
import { parseQuery, filterSections, countCards } from './toolSearch'
import { WC_SECTIONS } from '../data/weatherClimateTools'
import { ES_SECTIONS } from '../data/earthSpaceTools'
import styles from './Landing.module.css'

// Landing page, / (Dec 2026). Logo, search across both hubs, and one door
// into each hub. No ads here: the page is mostly navigation.

const BASE = import.meta.env.BASE_URL

// Email kept out of the markup as plaintext, as in the site header.
const CONTACT_EMAIL_B64 = 'am9zaHQzMTEzQHlhaG9vLmNvbQ=='
function handleEmail(e) {
  e.preventDefault()
  window.location.href = `mailto:${atob(CONTACT_EMAIL_B64)}`
}

// Weather & Climate door shows observed data; Earth & Space door shows
// models and simulations.
const DOORS = [
  {
    to:      '/weatherandclimate',
    name:    'Weather & Climate',
    accent:  '#6FA3F5',
    tags:    'Weather · Climate · Sun · Water',
    lead:    'Observe and analyze.',
    line:    'Live and historical weather, climate and solar data.',
    count:   countCards(WC_SECTIONS),
    thumbs:  ['season-map', 'pacific-sst-map', 'global-temperature-context', 'solar-wavelengths-viewer'],
  },
  {
    to:      '/earthandspace',
    name:    'Earth & Space',
    accent:  '#B78F36',
    tags:    'Astronomy · Geology · Meteorology · Climate',
    lead:    'Learn and explore.',
    line:    'Interactive tools for students and teachers of NY State Earth & Space Science, including explorable versions of the 2026 Reference Tables.',
    count:   countCards(ES_SECTIONS),
    thumbs:  ['the-suns-path', 'river-landscapes', 'snow-sleet-freezing-rain', 'igneous-crystallization'],
  },
]

// Every card from both hubs, once each (a few Earth & Space tools appear in
// two sections), labelled with its hub for the search results.
function flatten(sections, hubLabel) {
  return sections.flatMap((s) => [...(s.cards || []), ...(s.subgroups || []).flatMap((g) => g.cards)])
    .map((card) => ({ ...card, hubLabel }))
}
const ALL_CARDS = (() => {
  const seen = new Set()
  return [...flatten(WC_SECTIONS, 'Weather & Climate'), ...flatten(ES_SECTIONS, 'Earth & Space')]
    .filter((c) => (seen.has(c.to) ? false : (seen.add(c.to), true)))
})()
const ALL_AS_SECTION = [{ cards: ALL_CARDS }]

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" />
    </svg>
  )
}

function Door({ door }) {
  return (
    <Link to={door.to} className={styles.door} style={{ '--hub': door.accent }}>
      <div className={styles.doorHead}>
        <h2 className={styles.doorName}>{door.name}</h2>
        <span className={styles.doorCount}>{door.count} tools</span>
        <span className={styles.doorTags}>{door.tags}</span>
      </div>
      <div className={styles.collage}>
        {door.thumbs.map((slug) => (
          <img key={slug} src={`${BASE}thumbs/${slug}.webp`} alt="" width="900" height="600" className={styles.tile} />
        ))}
      </div>
      <p className={styles.doorLine}><strong>{door.lead}</strong> {door.line}</p>
    </Link>
  )
}

export default function Landing() {
  const [query, setQuery] = useState('')
  const terms   = useMemo(() => parseQuery(query), [query])
  const results = useMemo(() => (terms.length ? filterSections(ALL_AS_SECTION, terms)[0]?.cards || [] : null), [terms])

  return (
    <div className={`page-container ${styles.page}`}>
      <section className={styles.top}>
        <h1 className={styles.logoWrap}>
          <img
            src={`${BASE}brand/contextclimate-logo-dark.svg`}
            alt="ContextClimate"
            className={styles.logo}
            width="660"
            height="186"
          />
        </h1>
        <p className={styles.tagline}>Weather and climate in context, and the Earth and space science behind it.</p>
        <label className={styles.search}>
          <SearchIcon />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
            placeholder="Search all tools — heatmaps, ENSO, minerals, tides…"
            aria-label="Search all tools"
            autoComplete="off"
            spellCheck="false"
          />
        </label>
      </section>

      {results ? (
        <section className={styles.results} aria-live="polite">
          <p className={styles.resultCount}>
            {results.length ? `${results.length} ${results.length === 1 ? 'tool matches' : 'tools match'}` : `No tools match “${query.trim()}”`}
          </p>
          <div className={styles.resultGrid}>
            {results.map((card) => <ToolCard key={card.to} {...card} />)}
          </div>
        </section>
      ) : (
        <section className={styles.doors}>
          {DOORS.map((d) => <Door key={d.to} door={d} />)}
        </section>
      )}

      <footer className={styles.footer}>
        <span className={styles.byline}>Created by Josh Timlin · Meteorologist and Earth &amp; Space Science teacher · Long Island, NY</span>
        <a href="#" onClick={handleEmail}>Email</a>
        <a href="https://x.com/Joshtimlin" target="_blank" rel="noopener noreferrer">@Joshtimlin on X</a>
        <span className={styles.device}>Built for Chromebook &amp; desktop</span>
      </footer>
    </div>
  )
}
