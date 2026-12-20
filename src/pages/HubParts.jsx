import { Link } from 'react-router-dom'
import ToolCard from '../components/ToolCard'
import HeroMeta from './HeroMeta'
import { countCards } from './toolSearch'
import styles from './Hub.module.css'

// Pieces shared by the two hub pages.

export function HubHero({ purpose, title, toolCount, children }) {
  return (
    <section className={styles.hero}>
      <HeroMeta toolCount={toolCount} />
      <p className={styles.purpose}>{purpose}</p>
      <h1 className={styles.title}>{title}</h1>
      {children}
      <p className={styles.teachers}>
        <Link to="/teachers">For teachers: downloads, printables and classroom use →</Link>
      </p>
    </section>
  )
}

// The contact line both hubs carry under their intro.
export function HubContact() {
  return (
    <p className={styles.contact}>
      Have an idea for a tool, or spot something that looks wrong? Send an{' '}
      <a href="mailto:josht3113@yahoo.com">email</a> or message{' '}
      <a href="https://x.com/Joshtimlin" target="_blank" rel="noopener noreferrer">@Joshtimlin on X</a>.
    </p>
  )
}

// One section: heading with the section colour underline and a count, then
// either a flat grid or labelled subgroups (Earth & Space's Astronomy).
export function HubSection({ id, title, accent, pulse, section }) {
  const n = countCards([section])
  return (
    <section id={id} className={styles.section}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle} style={{ '--section-accent': accent }}>
          {title}
          {pulse && <span className={styles.livePulse} aria-hidden="true" />}
        </h2>
        <span className={styles.sectionCount}>{n} {n === 1 ? 'tool' : 'tools'}</span>
      </div>
      {section.subgroups
        ? section.subgroups.map((sub) => (
            <div key={sub.key} className={styles.subgroup}>
              <h3 className={styles.subgroupTitle}>{sub.label}</h3>
              <CardGrid cards={sub.cards} />
            </div>
          ))
        : <CardGrid cards={section.cards} />}
    </section>
  )
}

export function CardGrid({ cards }) {
  return (
    <div className={styles.grid}>
      {cards.map((card) => <ToolCard key={card.to + card.title} {...card} />)}
    </div>
  )
}

export { styles as hubStyles }
