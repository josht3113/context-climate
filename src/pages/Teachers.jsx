import { useState } from 'react'
import { Link } from 'react-router-dom'
import { HubContact, hubStyles } from './HubParts'
import { ES_SECTIONS } from '../data/earthSpaceTools'
import { PRINT_ROUTES, LAB_FILES, IT_HOSTS } from '../data/teacherInfo'
import styles from './Teachers.module.css'

// Teachers page, /teachers. Topic lists are built from the Earth & Space hub
// data (src/data/earthSpaceTools.js); print and lab flags from teacherInfo.js.

const THUMB = (slug) => `${import.meta.env.BASE_URL}thumbs/${slug}.webp`

const USES = [
  {
    thumb: 'sea-land-breezes',
    title: 'Show a phenomenon',
    text: 'Step through it at the front of the room. Snap buttons jump to the key states; Play moves between them.',
  },
  {
    thumb: 'air-masses',
    title: 'Let students explore',
    text: 'Each student works a tool on their own Chromebook and records what they find on paper.',
  },
  {
    thumb: 'water-budget',
    title: 'Pair it with a worksheet',
    text: 'Lab-mode links hide the values students are meant to find. Put one on your handout as a QR code.',
  },
  {
    thumb: 'hurricane-climatology',
    title: 'Build it into your slides',
    text: 'Download any view as a PNG, or an animation as a GIF or MP4.',
  },
]

const FORMATS = [
  { tag: 'PNG', text: 'Any panel, or the whole tool, at high resolution.' },
  { tag: 'GIF', text: 'Animated tools step through their key states. Drops straight into Google Slides.' },
  { tag: 'MP4', text: 'The same sequence as 1080p video.' },
  { tag: '⎙ PDF', text: 'Black and white, letter size, ready to copy. A Student copy, plus a Teacher copy with the values filled in.' },
]

// Topic sections (everything but the ESSRT block), each split into its
// subgroups, or one unnamed group when a section has none.
const TOPICS = ES_SECTIONS.filter((s) => s.key !== 'essrt').map((s) => ({
  key: s.key,
  label: s.label,
  accent: s.accent,
  groups: s.subgroups
    ? s.subgroups.map((g) => ({ key: g.key, label: g.label, cards: g.cards }))
    : [{ key: s.key, label: null, cards: s.cards }],
}))
const ESSRT = ES_SECTIONS.find((s) => s.key === 'essrt')

const IT_NOTE = [
  'Please allow contextclimate.io for classroom use. It is a free Earth and space science teaching site: no ads, no student logins, and nothing students enter is sent to or kept by the site. Anonymous visit counts use Google Analytics.',
  '',
  'Pages also load fonts and code libraries from:',
  IT_HOSTS.libraries.join(', '),
  '',
  'Some tools load live data from:',
  IT_HOSTS.data.join(', '),
].join('\n')

function Section({ id, title, children }) {
  return (
    <section id={id} className={styles.section}>
      <div className={hubStyles.sectionHead}>
        <h2 className={hubStyles.sectionTitle} style={{ '--section-accent': 'var(--color-link)' }}>{title}</h2>
      </div>
      {children}
    </section>
  )
}

function ToolRow({ card }) {
  const base = card.to.split('?')[0]
  const lab = LAB_FILES[base]
  return (
    <li className={styles.toolRow}>
      <Link to={card.to} className={styles.toolLink}>{card.title}</Link>
      {(PRINT_ROUTES.has(card.to) || PRINT_ROUTES.has(base)) && <span className={styles.chip} title="Print PDF">⎙ PDF</span>}
      {lab && (
        <a
          className={`${styles.chip} ${styles.chipLink}`}
          href={`${import.meta.env.BASE_URL}${lab}?lab=1`}
          target="_blank"
          rel="noopener noreferrer"
          title="Opens lab mode in a new tab"
        >
          Lab link
        </a>
      )}
    </li>
  )
}

function CopyBox({ text }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      // Clipboard blocked: the text is selectable in the box.
    }
  }
  return (
    <div className={styles.copyBox}>
      <pre className={styles.copyText}>{text}</pre>
      <button type="button" className={styles.copyBtn} onClick={copy}>
        {copied ? 'Copied' : 'Copy note'}
      </button>
    </div>
  )
}

export default function Teachers() {
  return (
    <div className="page-container">
      <section className={hubStyles.hero}>
        <p className={hubStyles.purpose}>For teachers</p>
        <h1 className={hubStyles.title}>Teaching with ContextClimate</h1>
        <p className={hubStyles.intro}>
          Free interactive models of Earth and space phenomena, built around NY State Earth &amp; Space
          Science and the 2026 Reference Tables. No accounts, no ads, nothing to install. Made for
          student Chromebooks.
        </p>
        <nav className={styles.jump} aria-label="On this page">
          <a href="#ways">Ways to use it</a>
          <a href="#downloads">Downloads</a>
          <a href="#topics">Tools by topic</a>
          <a href="#privacy">Privacy &amp; access</a>
          <a href="#terms">Terms of use</a>
        </nav>
      </section>

      <Section id="ways" title="Ways to use it">
        <div className={styles.useGrid}>
          {USES.map((u) => (
            <figure key={u.title} className={styles.useCard}>
              <img src={THUMB(u.thumb)} alt="" className={styles.useImg} loading="lazy" />
              <figcaption>
                <h3 className={styles.useTitle}>{u.title}</h3>
                <p className={styles.useText}>{u.text}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section id="downloads" title="Downloads">
        <div className={styles.formatGrid}>
          {FORMATS.map((f) => (
            <div key={f.tag} className={styles.format}>
              <span className={styles.formatTag}>{f.tag}</span>
              <p className={styles.formatText}>{f.text}</p>
            </div>
          ))}
        </div>
        <p className={styles.note}>
          Downloads are in each tool&rsquo;s header. Tools marked <span className={styles.chip}>⎙ PDF</span> below
          have a print download; more are on the way.
        </p>
      </Section>

      <Section id="topics" title="Tools by topic">
        <p className={styles.note}>
          <span className={styles.chip}>⎙ PDF</span> print download ·{' '}
          <span className={styles.chip}>Lab link</span> opens lab mode in a new tab; copy that address for a QR code.
        </p>
        {TOPICS.map((t) => (
          <div key={t.key} className={styles.topic}>
            <h3 className={styles.topicTitle} style={{ '--topic-accent': t.accent }}>{t.label}</h3>
            <div className={styles.groupGrid}>
              {t.groups.map((g) => (
                <div key={g.key} className={styles.group}>
                  {g.label && <h4 className={styles.groupTitle}>{g.label}</h4>}
                  <ul className={styles.toolList}>
                    {g.cards.map((c) => <ToolRow key={c.to + c.title} card={c} />)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ))}
        {ESSRT && (
          <div className={styles.topic}>
            <h3 className={styles.topicTitle} style={{ '--topic-accent': ESSRT.accent }}>By Reference Tables page</h3>
            <ul className={`${styles.toolList} ${styles.essrtList}`}>
              {ESSRT.cards.map((c) => (
                <li key={c.to} className={styles.toolRow}>
                  <span className={styles.pageNo}>{(c.tags || []).find((x) => /^Pages?\s/.test(x)) || ''}</span>
                  <Link to={c.to} className={styles.toolLink}>{c.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section id="privacy" title="Privacy & access">
        <ul className={styles.facts}>
          <li>Students don&rsquo;t sign in, and nothing they enter in a tool is sent to or kept by the site.</li>
          <li>No ads.</li>
          <li>
            Visits are counted anonymously with Google Analytics.{' '}
            <a href={`${import.meta.env.BASE_URL}privacy.html`}>Privacy policy</a>
          </li>
        </ul>
        <h3 className={styles.subTitle}>Blocked at your school?</h3>
        <p className={styles.body}>Send this to your IT department:</p>
        <CopyBox text={IT_NOTE} />
      </Section>

      <Section id="terms" title="Terms of use">
        <p className={styles.body}>
          Use anything here in your teaching: show the tools in class, and put downloads in your slides,
          handouts, assessments and learning management system. Please keep the contextclimate.io credit on
          images and printouts. Downloads may not be sold or reposted as your own. Some images and data carry
          their own licenses; each tool&rsquo;s source line names them.
        </p>
      </Section>

      <section className={styles.contactWrap}>
        <HubContact />
      </section>
    </div>
  )
}
