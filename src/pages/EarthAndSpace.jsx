import { Fragment, useMemo, useState } from 'react'
import SectionNav from './SectionNav'
import { HubHero, HubContact, HubSection, hubStyles as styles } from './HubParts'
import { parseQuery, filterSections, countCards } from './toolSearch'
import AdUnit from '../components/AdUnit'
import AdRails from '../components/AdRails'
import { ES_SECTIONS as SECTIONS } from '../data/earthSpaceTools'

// Earth & Space hub, /earthandspace. Card data: src/data/earthSpaceTools.js.

// In-page ad: responsive banner, placed after this section while the tool
// filter is empty.
const AD_SLOT_INLINE   = '5331535145'
const AD_AFTER_SECTION = 'essrt'

const NAV_SECTIONS = SECTIONS.map(({ key, label, accent }) => ({ id: key, label, accent }))

const TOTAL_TOOLS = countCards(SECTIONS)

export default function EarthAndSpace() {
  const [query, setQuery] = useState('')
  const terms           = useMemo(() => parseQuery(query), [query])
  const visibleSections = useMemo(() => filterSections(SECTIONS, terms), [terms])
  const resultCount     = useMemo(() => countCards(visibleSections), [visibleSections])
  const emptyIds = useMemo(() => {
    const visible = new Set(visibleSections.map((s) => s.key))
    return NAV_SECTIONS.filter((s) => !visible.has(s.id)).map((s) => s.id)
  }, [visibleSections])

  return (
    <div className="page-container">
      <AdRails />

      <HubHero purpose="Learn and explore" title="Earth & Space Science" toolCount={TOTAL_TOOLS}>
        <p className={styles.intro}>
          Interactive tools for students and teachers of NY State Earth &amp; Space Science, including explorable versions of the 2026 Reference Tables.
        </p>
        <HubContact />
      </HubHero>

      <SectionNav
        sections={NAV_SECTIONS}
        query={query}
        onQueryChange={setQuery}
        emptyIds={emptyIds}
        resultCount={resultCount}
        totalCount={TOTAL_TOOLS}
        searchPlaceholder={`Filter ${TOTAL_TOOLS} tools`}
      />

      {resultCount === 0 && (
        <p className={styles.empty}>No tools match “{query.trim()}”.</p>
      )}

      {visibleSections.map((section) => (
        <Fragment key={section.key}>
          <HubSection
            id={section.key}
            title={section.label}
            accent={section.accent}
            section={section}
          />
          {section.key === AD_AFTER_SECTION && !query.trim() && (
            <AdUnit slot={AD_SLOT_INLINE} format="horizontal" className={styles.adBreak} />
          )}
        </Fragment>
      ))}
    </div>
  )
}
