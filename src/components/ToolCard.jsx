import { Link } from 'react-router-dom'
import styles from './ToolCard.module.css'

// One card for both hubs and the landing page's search results.
// Open-gallery layout: framed 3:2 thumbnail, title, three-line description,
// plain meta line. No box, no accent stripe — the section heading carries the
// section's colour. `footerTags` are not shown, but toolSearch still matches
// them.

// "Updates Hourly" → "Updates hourly": the meta line reads as a sentence.
function metaText(tags) {
  return (tags || [])
    .map((t) => (t.startsWith('Updates ') ? 'Updates ' + t.slice(8).toLowerCase() : t))
    .join('  ·  ')
}

export default function ToolCard({ tags, title, description, to, thumb, status, slow, hubLabel }) {
  const isSoon = status === 'soon'
  const meta = [hubLabel, metaText(tags)].filter(Boolean).join('  ·  ')

  const inner = (
    <>
      <div className={styles.frame}>
        {thumb && (
          <img
            src={thumb}
            alt=""
            width="900"
            height="600"
            loading="lazy"
            decoding="async"
            className={styles.img}
          />
        )}
      </div>
      <h3 className={styles.title}>{title}</h3>
      <p className={styles.desc}>{description}</p>
      <p className={styles.meta}>
        {isSoon ? 'In development' : meta}
        {slow && !isSoon && <span title="Data fetch may take ~30 seconds">  ·  ~30 s load</span>}
      </p>
    </>
  )

  if (isSoon) return <div className={`${styles.card} ${styles.soon}`}>{inner}</div>
  return <Link to={to} className={styles.card}>{inner}</Link>
}
