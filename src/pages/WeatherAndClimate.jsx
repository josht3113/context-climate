import { Fragment, useMemo, useState } from 'react'
import SectionNav from './SectionNav'
import { HubHero, HubContact, HubSection, hubStyles as styles } from './HubParts'
import { parseQuery, filterSections, countCards } from './toolSearch'
import AdUnit from '../components/AdUnit'
import AdRails from '../components/AdRails'
import { WC_SECTIONS as SECTIONS } from '../data/weatherClimateTools'

// Weather & Climate hub, /weatherandclimate (was the home page until Dec 2026).
// Card data: src/data/weatherClimateTools.js.

// In-page ad: responsive banner, placed after this section while the tool
// filter is empty.
const AD_SLOT_INLINE   = '5331535145'
const AD_AFTER_SECTION = 'climatology'

// Section list for the jump nav. Derived from the FULL SECTIONS, not the
// filtered list — the nav keeps every link (dimmed when empty) while filtering.
const NAV_SECTIONS = SECTIONS.map((section) => ({
  id:     section.id,
  label:  section.navLabel ?? section.label,
  accent: `var(${section.accentVar})`,
}))

const TOTAL_TOOLS = countCards(SECTIONS)

export default function WeatherAndClimate() {
  const [query, setQuery] = useState('')
  const terms           = useMemo(() => parseQuery(query), [query])
  const visibleSections = useMemo(() => filterSections(SECTIONS, terms), [terms])
  const resultCount     = useMemo(() => countCards(visibleSections), [visibleSections])
  const emptyIds = useMemo(() => {
    const visible = new Set(visibleSections.map((s) => s.id))
    return NAV_SECTIONS.filter((s) => !visible.has(s.id)).map((s) => s.id)
  }, [visibleSections])

  return (
    <div className="page-container">
      <AdRails />

      <HubHero purpose="Observe and analyze" title="Weather & Climate" toolCount={TOTAL_TOOLS}>
        <p className={styles.intro}>
          Live and historical weather, climate and solar data: dig into a specific phenomenon, track trends in the record, or get context on what’s happening right now.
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
        <Fragment key={section.id}>
          <HubSection
            id={section.id}
            title={section.label.split('  ·  ')[0]}
            accent={`var(${section.accentVar})`}
            pulse={section.pulse}
            section={section}
          />
          {section.id === AD_AFTER_SECTION && !query.trim() && (
            <AdUnit slot={AD_SLOT_INLINE} format="horizontal" className={styles.adBreak} />
          )}
        </Fragment>
      ))}
    </div>
  )
}
