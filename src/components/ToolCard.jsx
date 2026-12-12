import { Link } from 'react-router-dom'
import styles from './ToolCard.module.css'

// One card component for both hub pages (Weather & Climate and Earth & Space).
// `accent` is any CSS color: a hex value or a var(--accent-…) reference.
export default function ToolCard({ tags, title, description, footerTags, to, accent, thumb, status, slow }) {
  const isSoon = status === 'soon'

  const inner = (
    <article
      className={`${styles.card} ${isSoon ? styles.cardSoon : ''}`}
      style={{ '--card-accent': isSoon ? 'var(--color-border)' : accent }}
    >
      <div className={styles.cardAccent} />

      <div className={styles.tagRow}>
        {tags.map((t) => (
          <span key={t} className={styles.cardTag}>{t}</span>
        ))}
        {slow && !isSoon && (
          <span className={styles.slowLabel} title="Data fetch may take ~30 seconds">~30 s load</span>
        )}
      </div>

      <h2 className={styles.cardTitle}>{title}</h2>
      <p className={styles.cardDesc}>{description}</p>

      {thumb && (
        <div className={styles.thumb}>
          <img src={thumb} alt={`${title} preview`} className={styles.thumbImg} />
          <div className={styles.thumbFade} />
        </div>
      )}

      <div className={styles.cardFooter}>
        {isSoon
          ? <span className={styles.soonLabel}>In Development</span>
          : <span className={styles.cardStat}>{footerTags.join(' · ')}</span>
        }
        {!isSoon && <span className={styles.cardArrow}>→</span>}
      </div>
    </article>
  )

  if (isSoon) return inner
  return <Link to={to} style={{ textDecoration: 'none' }}>{inner}</Link>
}
