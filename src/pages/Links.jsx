import { useEffect, useMemo, useState } from 'react'
import { hubStyles } from './HubParts'
import { LINK_SECTIONS } from '../data/linkLibrary'
import t from './Teachers.module.css'
import styles from './Links.module.css'

// Link library, /links. Not linked from anywhere on the site and marked
// noindex. Layout follows the Teachers page; data in src/data/linkLibrary.js.

const host = (url) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

const norm = (s) => (s || '').toLowerCase()

const TOTAL = LINK_SECTIONS.reduce(
  (n, s) => n + s.topics.reduce((m, tp) => m + tp.videos.length + tp.groups.reduce((k, g) => k + g.links.length, 0), 0),
  0,
)

function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    const prevTitle = document.title
    document.title = 'Links | ContextClimate'
    return () => {
      meta.remove()
      document.title = prevTitle
    }
  }, [])
}

// Filter a section down to what matches the query. Empty groups, topics and
// sections drop out.
function filterSection(section, q) {
  if (!q) return section
  const hit = (...fields) => fields.some((f) => norm(f).includes(q))
  const topics = section.topics
    .map((tp) => {
      const topicHit = hit(tp.label)
      const groups = tp.groups
        .map((g) => ({
          ...g,
          links: topicHit || hit(g.label) ? g.links : g.links.filter((l) => hit(l.title, host(l.url))),
        }))
        .filter((g) => g.links.length)
      const videos = topicHit ? tp.videos : tp.videos.filter((v) => hit(v.title, v.sub, 'video', 'youtube'))
      return { ...tp, groups, videos }
    })
    .filter((tp) => tp.groups.length || tp.videos.length)
  return { ...section, topics }
}

function LinkRow({ link, showHost = true }) {
  return (
    <li className={t.toolRow}>
      <a href={link.url} className={t.toolLink} target="_blank" rel="noopener noreferrer">{link.title}</a>
      {showHost && <span className={styles.host}>{host(link.url)}</span>}
    </li>
  )
}

function Videos({ videos }) {
  // Keep the videos in their sub-topic blocks, in data order.
  const blocks = []
  for (const v of videos) {
    const last = blocks[blocks.length - 1]
    if (last && last.sub === v.sub) last.items.push(v)
    else blocks.push({ sub: v.sub, items: [v] })
  }
  return (
    <div className={styles.videos}>
      <h4 className={t.groupTitle}>Videos</h4>
      <div className={styles.videoCols}>
        {blocks.map((b) => (
          <div key={b.sub} className={styles.videoBlock}>
            <h5 className={styles.videoSub}>{b.sub}</h5>
            <ul className={t.toolList}>
              {b.items.map((v) => <LinkRow key={v.url} link={v} showHost={false} />)}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function Topic({ sectionKey, topic }) {
  return (
    <div id={`${sectionKey}-${topic.key}`} className={t.topic}>
      <h3 className={t.topicTitle} style={{ '--topic-accent': topic.accent }}>{topic.label}</h3>
      {topic.groups.length > 0 && (
        <div className={t.groupGrid}>
          {topic.groups.map((g, i) => (
            <div key={(g.label || '') + i} className={t.group}>
              {g.label && <h4 className={t.groupTitle}>{g.label}</h4>}
              <ul className={t.toolList}>
                {g.links.map((l) => <LinkRow key={l.url} link={l} />)}
              </ul>
            </div>
          ))}
        </div>
      )}
      {topic.videos.length > 0 && <Videos videos={topic.videos} />}
    </div>
  )
}

export default function Links() {
  useNoIndex()
  const [query, setQuery] = useState('')
  const q = norm(query.trim())

  const sections = useMemo(
    () => LINK_SECTIONS.map((s) => filterSection(s, q)).filter((s) => s.topics.length),
    [q],
  )
  const shown = sections.reduce(
    (n, s) => n + s.topics.reduce((m, tp) => m + tp.videos.length + tp.groups.reduce((k, g) => k + g.links.length, 0), 0),
    0,
  )

  return (
    <div className="page-container">
      <section className={hubStyles.hero}>
        <p className={hubStyles.purpose}>Link library</p>
        <h1 className={hubStyles.title}>Links</h1>
        <div className={styles.filterRow}>
          <input
            type="search"
            className={styles.filter}
            placeholder="Filter by name, site or topic"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Filter links"
          />
          <span className={styles.count}>{q ? `${shown} of ${TOTAL}` : `${TOTAL} links`}</span>
        </div>
        {!q && (
          <nav className={styles.jumpRows} aria-label="On this page">
            {LINK_SECTIONS.map((s) => (
              <div key={s.key} className={styles.jumpRow}>
                <a href={`#${s.key}`} className={styles.jumpSection}>{s.label}</a>
                <div className={t.jump}>
                  {s.topics.map((tp) => (
                    <a key={tp.key} href={`#${s.key}-${tp.key}`}>{tp.label}</a>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        )}
      </section>

      {sections.map((s) => (
        <section key={s.key} id={s.key} className={t.section}>
          <div className={hubStyles.sectionHead}>
            <h2 className={hubStyles.sectionTitle} style={{ '--section-accent': 'var(--color-link)' }}>{s.label}</h2>
          </div>
          {s.topics.map((tp) => <Topic key={tp.key} sectionKey={s.key} topic={tp} />)}
        </section>
      ))}

      {q && sections.length === 0 && <p className={t.note}>No links match “{query.trim()}”.</p>}
    </div>
  )
}
