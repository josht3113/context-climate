import { Fragment, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import styles from './Home.module.css'
import SectionNav from './SectionNav'
import HeroMeta from './HeroMeta'
import { parseQuery, filterSections, countCards } from './toolSearch'
import AdUnit from '../components/AdUnit'
import AdRails from '../components/AdRails'

// In-page ad: responsive banner, placed after this section while the tool
// filter is empty.
const AD_SLOT_INLINE   = '5331535145'
const AD_AFTER_SECTION = 'essrt'

// ── Accent colors per section ─────────────────────────────────────────────────
const ACCENT = {
  essrt:    '#B78F36',          // brass/ledger gold — reference/document feel
  geology:  'var(--accent-geology)', // moss green
  meteor:   '#4F9FBB',          // deep sky-cyan
  astro:    '#998FC2',          // deep indigo-purple
  review:   '#D67E60',          // rust — matches --accent-seasons used by the tool
}

// ── Section data ──────────────────────────────────────────────────────────────
const SECTIONS = [

  // ── ESSRT Pages ──────────────────────────────────────────────────────────────────
  {
    key:    'essrt',
    label:  'ESSRT Pages',
    accent: ACCENT.essrt,
    cards: [
      {
        tags:        ['ESSRT', 'Page 2', 'Interactive'],
        title:       'Solar System Objects Data Table',
        description: 'Explore ESSRT page 2 interactively — sort any column, switch to Earth = 1 units, and open any object to see its axial tilt and true orbit shape drawn from its own row of data.',
        footerTags:  ['Planets', 'Orbital Eccentricity', 'Axial Tilt'],
        to:          '/ESSRT_2',
        thumb:       '/ESSRT_2_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 3', 'Interactive'],
        title:       'Electromagnetic Spectrum & Emission Spectra',
        description: "Explore ESSRT page 3 interactively — jump to radio, visible light or X-rays, race two waves, fire photons at molecules, and read the emission spectra of six elements line by line.",
        footerTags:  ['Wavelength', 'Frequency', 'Photon Energy'],
        to:          '/ESSRT_3',
        thumb:       '/ESSRT_3_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 4', 'Interactive'],
        title:       'H-R Diagram',
        description: 'Explore ESSRT page 4 interactively — compare stars by temperature, luminosity, mass and main-sequence lifetime, with a Match ESSRT view and the printed page.',
        footerTags:  ['Luminosity', 'Spectral Class', 'Lifetime'],
        to:          '/earthandspace/hr-diagram',
        thumb:       '/HRdiagram_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 5', 'Interactive'],
        title:       'Life Cycles of Stars Model',
        description: 'Explore ESSRT page 5 interactively — slide a star\'s mass to light its path, follow a Sun-like, massive or low-mass star through every stage, and see real images and true-scale models of each one.',
        footerTags:  ['Stellar Evolution', 'Star Mass', 'Supernova'],
        to:          '/ESSRT_5',
        thumb:       '/ESSRT_5_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Pages 6 & 7', 'Interactive'],
        title:       'Geologic History of NY State',
        description: 'Explore ESSRT pages 6–7 interactively with zoom and overlay functions, as well as information about key index fossils.',
        footerTags:  ['Geologic Time', 'Fossils', 'New York State'],
        to:          '/ESSRT_6_7',
        thumb:       '/ESSRT_6_7_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Pages 8, 9, 10', 'Interactive'],
        title:       'Bedrock | Resources | Landscape Regions',
        description: 'Interactive versions of pages 8, 9 and 10. Zoom function, latitude/longitude toggle, "scrap paper" function for measuring distances, plus a digital topographic map of NY State.',
        footerTags:  ['Elevation', 'Latitude', 'Longitude'],
        to:          '/ESSRT_8_9_10',
        thumb:       '/ESSRT_8_9_10_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 11', 'Interactive'],
        title:       "Earth's Interior",
        description: "Explore ESSRT page 11 interactively — drag a probe from the crust to the center to read each layer's density, pressure and temperature, morph the model to true scale, and trace seismic waves through the core.",
        footerTags:  ["Earth's Layers", 'Lithosphere', 'Density'],
        to:          '/ESSRT_11',
        thumb:       '/ESSRT_11_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 12', 'Interactive'],
        title:       'Radiometric Dating & Hotspots',
        description: 'Explore ESSRT page 12 interactively — follow the table and the map stop by stop, probe any sample age right on the printed table, compare half-lives and dating ranges, then watch the Hawaiian and Yellowstone chains build over a hotspot.',
        footerTags:  ['Half-Life', 'Radiometric Dating', 'Hotspots'],
        to:          '/ESSRT_12',
        thumb:       '/ESSRT_12_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 14', 'Interactive'],
        title:       'Igneous Rock Composition',
        description: 'Explore ESSRT page 14 interactively — drag a line across the composition chart to read each mineral\'s percentage, see the same minerals light up on Bowen\'s Reaction Series, measure each band top − bottom, and watch the rock\'s texture change from granite to peridotite.',
        footerTags:  ['Bowen\'s Reaction Series', 'Mineral Composition', 'Igneous Rocks'],
        to:          '/ESSRT_14',
        thumb:       '/ESSRT_14_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 15', 'Interactive'],
        title:       'Rock Cycle Infographic',
        description: 'Explore ESSRT page 15 interactively — click any marker on the rock cycle diagram to unpack processes, structures and other important aspects of the rock cycle. Guided tour and rock types functions available.',
        footerTags:  ['Igneous', 'Sedimentary', 'Metamorphic'],
        to:          '/ESSRT_15',
        thumb:       '/ESSRT_15_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Pages 16 & 17', 'Interactive'],
        title:       'Mineral Identification',
        description: 'Explore ESSRT pages 16–17 interactively — click any box to light its path through the flowchart, follow a mineral from Start Here step by step, key out a sample one test at a time, and compare hardness ranges against the Mohs scale and its tools.',
        footerTags:  ['Mineral ID', 'Mohs Scale', 'Cleavage & Streak'],
        to:          '/ESSRT_16_17',
        thumb:       '/ESSRT_16_17_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 18', 'Interactive'],
        title:       'Weather Map Symbols',
        description: 'Explore ESSRT page 18 interactively — read the printed station model one part at a time, build wind barbs, turn the wind, decode pressure codes, then build your own station model with every 2026 weather symbol.',
        footerTags:  ['Station Models', 'Weather Symbols', 'Pressure Codes'],
        to:          '/ESSRT_18',
        thumb:       '/ESSRT_18_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 19', 'Interactive'],
        title:       'Planetary Wind Belts',
        description: 'Explore ESSRT page 19 interactively — follow a 14-stop tour that lights up each belt, cell and jet stream on both the map and the cross section, probe any latitude, read any wind arrow on a compass, then watch each stop in motion in the circulation model.',
        footerTags:  ['Wind Belts', 'Pressure Belts', 'Jet Streams'],
        to:          '/ESSRT_19',
        thumb:       '/ESSRT_19_thumbnail.png',
        status:      'live',
      },
      {
        tags:        ['ESSRT', 'Page 20', 'Interactive'],
        title:       'Surface Ocean Currents',
        description: 'Explore ESSRT page 20 interactively — trace each gyre around its ocean, color the key, lay the page 19 wind belts underneath and read any current\'s direction, then compare warm and cold currents with real ocean temperatures, coastal climates and drifting buoys.',
        footerTags:  ['Ocean Currents', 'Gyres', 'Warm & Cold Currents'],
        to:          '/ESSRT_20',
        thumb:       '/ESSRT_20_thumbnail.png',
        status:      'live',
      },
    ],
  },

  // ── Astronomy ────────────────────────────────────────────────────────────────────
  {
    key:    'astro',
    label:  'Astronomy',
    accent: ACCENT.astro,
    subgroups: [
      {
        key:   'observing-sky',
        label: "Earth's Motions & the Sky",
        cards: [
          {
            tags:        ['Seasons', 'Interactive'],
            title:       'Angle of Insolation',
            description: 'Tilt a board under a flashlight, aim sunlight at a globe, and follow noon sunlight on Long Island through the year — measure how angle spreads energy over area.',
            footerTags:  ['Insolation', 'Intensity', 'Duration'],
            to:          '/earthandspace/angle-of-insolation',
            thumb:       '/angle_of_insolation_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Apparent Motion', 'Interactive'],
            title:       "The Sun's Path",
            description: "Watch the Sun trace its daily arc across a south-facing sky on the first day of each season at 41-degrees north and at the Arctic Circle.",
            footerTags:  ['Solar Altitude', 'Seasons'],
            to:          '/earthandspace/suns-path',
            thumb:       '/TheSunsPath_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Seasons', 'Real Sun Data', 'Interactive'],
            title:       'Sun Calendar',
            description: 'Sunrise, sunset, day length, noon sun angle and insolation for any place and year — with maps of every latitude through the year and a day-by-day calendar.',
            footerTags:  ['Duration of Insolation', 'Noon Sun Angle', 'Latitude'],
            to:          '/earthandspace/sun-calendar',
            thumb:       '/SunCalendar_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Seasons', 'Interactive'],
            title:       'Seasons Explorer',
            description: 'Move Earth around its orbit and watch the direct rays sweep between the tropics, with noon Sun angle, daylight and intensity for any latitude. Change the axial tilt to see how the seasons respond.',
            footerTags:  ['Axial Tilt', 'Insolation', 'Solstices & Equinoxes'],
            to:          '/earthandspace/seasons-explorer',
            thumb:       '/seasons_explorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Apparent Motion', 'Interactive'],
            title:       'The Turning Sky',
            description: 'Take a virtual step outside on a Long Island night and watch the sky turn. Toggle between north-facing or south-facing views, and daily or yearly temporal scales.',
            footerTags:  ['Celestial Observation', 'Circumpolar Stars'],
            to:          '/earthandspace/turning-sky',
            thumb:       '/TheTurningSky_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Orbital Mechanics', 'Interactive'],
            title:       'Planetary Retrograde Motion',
            description: 'Watch apparent retrograde motion emerge from the geometry of orbits, and trace the looping path it draws across the sky.',
            footerTags:  ['Astronomy', 'Orbital Mechanics'],
            to:          '/earthandspace/planetary-retrograde',
            thumb:       '/PlanetaryRetrograde_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ["Earth's Rotation", 'Interactive'],
            title:       'Foucault Pendulum',
            description: 'Time-lapse a Foucault pendulum at any latitude and compare how fast, and which way, its swing turns from pole to equator.',
            footerTags:  ["Earth's Rotation", 'Latitude', 'Evidence'],
            to:          '/earthandspace/foucault-pendulum',
            thumb:       '/foucault_pendulum_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Human Impacts', 'Interactive'],
            title:       'Light Pollution Explorer',
            description: 'Map the sky glow across Long Island, then compare your night sky with the Catskills and the darkest places on Earth.',
            footerTags:  ['Sky Glow', 'Limiting Magnitude', 'Milky Way'],
            to:          '/earthandspace/light-pollution-explorer',
            thumb:       '/light_pollution_explorer_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'earth-moon',
        label: 'The Earth–Moon System',
        cards: [
          {
            tags:        ['Moon Motion', 'Interactive'],
            title:       'Tracking the Moon',
            description: 'Follow the real Moon across a Long Island sky: watch it move west with the stars hour by hour, then hold the clock and watch it step east night to night as its phase changes. Prints a matching black-and-white horizon sheet.',
            footerTags:  ['Rotation', 'Revolution'],
            to:          '/earthandspace/tracking-the-moon',
            thumb:       '/TrackingTheMoon_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Moon Phases', 'Interactive'],
            title:       'Lunar Phase Simulator',
            description: 'Explore why we observe different moon phases over the course of a month, and discover why we always see the same side of the moon from Earth. Sync to Today button pulls up tonight\'s real phase.',
            footerTags:  ['Moon Phases', 'Tidal Locking'],
            to:          '/earthandspace/moon-phase-simulator',
            thumb:       '/MoonPhaseSimulator_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Lunar Cycle', 'Interactive'],
            title:       'Sidereal vs Synodic Month',
            description: 'Why does a complete cycle of Moon phases take 29.5 days when the Moon orbits Earth in just 27.3 days? Explore the geometry behind the sidereal and synodic month through an animated orbital simulation.',
            footerTags:  ['Moon Phases', 'Orbital Mechanics'],
            to:          '/earthandspace/sidereal-synodic-month',
            thumb:       '/SiderealSynodicMonth_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Tidal Forces', 'Interactive'],
            title:       'Tidal Locking',
            description: 'Why we only ever see one side of the Moon: steer a moon so one crater always faces its planet, watch tides brake a fast-spinning moon until it locks, see the bulges and twist that do it, then follow Earth\'s own slowing spin from Devonian corals to a far-future lock.',
            footerTags:  ['Tidal Locking', 'Rotation & Revolution'],
            to:          '/earthandspace/tidal-locking',
            thumb:       '/TidalLocking_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Tidal Forces', 'Interactive'],
            title:       'Tidal Rhythm',
            description: 'See why the Moon raises two tidal bulges, watch spring and neap tides emerge from the different alignment patterns of the Earth, Sun and Moon, and view real NOAA tide data from two Long Island stations.',
            footerTags:  ['Tides', 'Spring & Neap Tides'],
            to:          '/earthandspace/tidal-rhythm',
            thumb:       '/TidalRhythm_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Eclipses', 'Interactive'],
            title:       'Eclipse Explorer',
            description: 'Why the Moon\'s shadow misses Earth most months: tilt the orbit, watch eclipse seasons line up twice a year, see every real new and full moon around today, and follow Saros families across 1,200 years.',
            footerTags:  ['Eclipse Seasons', 'Saros'],
            to:          '/earthandspace/eclipse-explorer',
            thumb:       '/EclipseExplorer_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'orbital-mechanics',
        label: 'Gravity & Orbits',
        cards: [
          {
            tags:        ['Gravity', 'Interactive'],
            title:       'Gravity & Orbits',
            description: "Turn gravity off mid-orbit, change the Sun's mass, move Earth closer or farther, and launch it faster or slower. Then compare Newton's forces with Einstein's curved spacetime, and make the Sun vanish to see how fast gravity travels.",
            footerTags:  ['Inertia', 'Universal Gravitation', 'Spacetime'],
            to:          '/earthandspace/gravity-orbits',
            thumb:       '/gravity_orbits_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Triangulation', 'Interactive'],
            title:       "Kepler's Triangulation",
            description: "Plot Mars the way Kepler did. Mark Earth from the Sun and sight Mars from Earth on two dates one Mars year apart, then find Mars where the lines cross. Plot twelve real positions to rebuild Mars's whole orbit.",
            footerTags:  ['Heliocentric Longitude', 'Geocentric Longitude'],
            to:          '/earthandspace/kepler-triangulation',
            thumb:       '/KeplerTriangulation_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Planet Formation', 'Interactive'],
            title:       'Planet Formation',
            description: "Explore the stages of planet formation from a spiraling disc of debris that grows into a collection of spheres by acrretion, eventually forming the solar system we recognize today.",
            footerTags:  ['Condensation', 'Accretion', 'Differentiation'],
            to:          '/earthandspace/planet-formation',
            thumb:       '/PlanetFormation_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ["Kepler's Laws", 'Interactive', '1 of 3'],
            title:       "Kepler's First Law",
            description: "Explore how eccentricity changes as the shape of planetary orbits range from nearly circular to highly elliptical. Change eccentricity, reveal geometry overlays for various properties, and animate the planet with realistic speed variation.",
            footerTags:  ["Ellipses", 'Eccentricity'],
            to:          '/earthandspace/kepler-law1-ellipses',
            thumb:       '/KeplerLaw1_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ["Kepler's Laws", 'Interactive', '2 of 3'],
            title:       "Kepler's Second Law",
            description: "Discover why planets move faster near their star and slower far away. Click to sweep equal areas in equal times, compare wedges at different orbital positions, and watch the speed arrow change in real time.",
            footerTags:  ["Orbital Velocity", 'Equal Areas'],
            to:          '/earthandspace/kepler-law2-areas',
            thumb:       '/KeplerLaw2_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ["Kepler's Laws", 'Interactive', '3 of 3'],
            title:       "Kepler's Third Law",
            description: "Race all planets simultaneously to see how orbital period changes as a function of distance from the Sun.",
            footerTags:  ["Planets", 'Orbital Period'],
            to:          '/earthandspace/kepler-law3-periods',
            thumb:       '/KeplerLaw3_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Space Travel', 'Interactive'],
            title:       'Mission to Mars',
            description: "Launch a rover toward Mars by timing your departure just right to meet the target at the perfect location. Watch the rover sweep a real Hohmann transfer ellipse, and see exactly how many days a mistimed launch misses by.",
            footerTags:  ['Hohmann Transfer', 'Launch Windows'],
            to:          '/earthandspace/mission-to-mars',
            thumb:       '/MissionToMars_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Gravity Game', 'Interactive'],
            title:       'Flapstronaut',
            description: 'Guide your astronaut through the cosmos in this physics-based arcade challenge. Navigate gravitational fields and orbital hazards — how long can you survive?',
            footerTags:  ['Gravity', 'Space Physics'],
            to:          '/earthandspace/flapstronaut',
            thumb:       '/flapstronaut_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Natural Law', 'Interactive'],
            title:       'The Inverse Square Law',
            description: "Measure a campfire's heat, judge distance from a lantern's brightness, and test which force law fits the planets.",
            footerTags:  ['Radiant Heat', 'Standard Candles', 'Gravity', 'Orbits'],
            to:          '/earthandspace/inverse-square-law',
            thumb:       '/InverseSquareLaw_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'milankovitch',
        label: 'Milankovitch Cycles',
        cards: [
          {
            tags:        ['Milankovitch Cycles', 'Interactive', '1 of 4'],
            title:       'Obliquity Explorer',
            description: 'Earth\'s tilt drifts between about 22° and 24.5° every ~41,000 years. Snap between minimum, today and maximum tilt to see how a bigger tilt brings stronger summer sunlight to 65°N — and whether last winter\'s snow survives. Then find where the tilt is heading now.',
            footerTags:  ['Axial Tilt', 'Milankovitch Cycles'],
            to:          '/earthandspace/obliquity-explorer',
            thumb:       '/ObliquityExplorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Milankovitch Cycles', 'Interactive', '2 of 4'],
            title:       'Precession Explorer',
            description: 'Earth\'s axis wobbles like a spinning top, swinging the north star from Thuban to Polaris to Vega. Compare a perihelion in January (today) with one in June to see how the timing of closest approach changes northern summers on a ~23,000-year rhythm.',
            footerTags:  ['Axial Precession', 'Milankovitch Cycles'],
            to:          '/earthandspace/precession-explorer',
            thumb:       '/PrecessionExplorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Milankovitch Cycles', 'Interactive', '3 of 4'],
            title:       'Eccentricity Explorer',
            description: 'Earth\'s orbit stretches from nearly circular to slightly oval over ~100,000 and ~405,000-year cycles. Snap between the lowest, today\'s and the highest eccentricity to see why it acts as the "volume knob" on precession\'s effect on summer sunlight.',
            footerTags:  ['Orbital Eccentricity', 'Milankovitch Cycles'],
            to:          '/earthandspace/eccentricity-explorer',
            thumb:       '/EccentricityExplorerMilankovitch_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Milankovitch Cycles', 'Interactive', '4 of 4'],
            title:       'The Stacked Signal',
            description: 'Add tilt, precession and eccentricity together to build the 65°N summer sunlight signal, switch each cycle on and off, then line it up against 450,000 years of Antarctic ice core temperatures — from the last warm period to the last ice age to today.',
            footerTags:  ['Milankovitch Cycles', 'Ice Ages'],
            to:          '/earthandspace/stacked-signal',
            thumb:       '/StackedSignal_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'light-spectra',
        label: 'Light & Spectra',
        cards: [
          {
            tags:        ['EM Spectrum', 'Interactive'],
            title:       'Electromagnetic Spectrum',
            description: 'See how wavelength, frequency and energy are linked across the whole spectrum — race two waves, size them against real objects, and fire photons at molecules to see what one photon can do.',
            footerTags:  ['Wavelength', 'Frequency', 'Photon Energy'],
            to:          '/ESSRT_3',
            thumb:       '/ESSRT_3_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Spectroscopy', 'Interactive', '2 of 5'],
            title:       'Spectral Analysis',
            description: 'Discover how every element leaves its own pattern of bright or dark lines on a spectrum — a fingerprint that provides information about the composition of stars and their motions.',
            footerTags:  ['Emission Spectra', 'Absorption Spectra'],
            to:          '/earthandspace/spectral-fingerprint-lab',
            thumb:       '/SpectralFingerprintLab_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Spectroscopy', 'Interactive', '3 of 5'],
            title:       'Doppler Shift Explorer',
            description: 'Set a star in motion toward or away from an observer and watch its entire spectral fingerprint shift together, and connect Doppler shift to how astronomers measure a star or galaxy\'s motion.',
            footerTags:  ['Redshift', 'Blueshift', 'Doppler Effect'],
            to:          '/earthandspace/doppler-shift-explorer',
            thumb:       '/DopplerShiftExplorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Spectroscopy', 'Interactive', '4 of 5'],
            title:       'Doppler Shift Challenge',
            description: 'Five spectra from five moving sources. Match each one to its element using the ESSRT reference patterns, then drag your reference into alignment.',
            footerTags:  ['Redshift', 'Blueshift', 'Spectral Lines'],
            to:          '/earthandspace/doppler-shift-challenge',
            thumb:       '/DopplerShiftChallenge_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'stars-cosmology',
        label: 'Stars & Cosmology',
        cards: [
          {
            tags:        ['Stellar Evolution', 'Interactive'],
            title:       'The H-R Diagram',
            description: 'Plot stars by temperature and luminosity to see why the H-R Diagram is one of the most powerful tools in stellar astronomy.',
            footerTags:  ['Luminosity', 'Stellar Classification'],
            to:          '/earthandspace/hr-diagram',
            thumb:       '/HRdiagram_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Stellar Evolution', 'Interactive'],
            title:       'Life Cycles of Stars',
            description: 'Follow a star of any of five masses across the H-R diagram from protostar to final fate, switch to true time to see how long each stage really lasts, or race all five to the present day.',
            footerTags:  ['Stellar Evolution', 'Nebula', 'Supernova'],
            to:          '/earthandspace/stellar-life-cycles',
            thumb:       '/StellarLifeCycles_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Stellar Evolution', 'Interactive'],
            title:       'Life Cycles of Stars Model',
            description: 'Slide a star\'s mass and watch its path light up on the ESSRT model — from nebula to white dwarf, neutron star or black hole — with real images and true-scale comparisons.',
            footerTags:  ['Star Mass', 'Stellar Fate', 'Recycling'],
            to:          '/ESSRT_5',
            thumb:       '/ESSRT_5_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Nucleosynthesis', 'Interactive'],
            title:       'The Core Furnace',
            description: 'Compare the Sun with a 25-solar-mass star and watch each one stop. Fusion is shown nucleus by nucleus, from the proton–proton chain to the alpha ladder that builds iron — plus the 170,000-year journey the Sun’s energy takes to escape its own core.',
            footerTags:  ['Fusion', 'Stellar Mass', 'Supernova'],
            to:          '/earthandspace/core-furnace',
            thumb:       '/CoreFurnace_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['The Sun', 'Live Data', 'Interactive'],
            title:       'Solar Wavelengths Viewer',
            description: 'See today\'s Sun in X-rays, ultraviolet and visible light, slide a lens or wipe between any two wavelengths, replay the last 24 hours against the live X-ray record, and revisit five past events from a Mercury transit to an X9 flare.',
            footerTags:  ['EM Spectrum', 'Solar Atmosphere', 'Solar Flares'],
            to:          '/earthandspace/solar-wavelengths-viewer',
            thumb:       '/SolarWavelengthsViewer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Cosmology', 'Interactive', '1 of 5'],
            title:       "Hubble's Law Explorer",
            description: 'Stretch a simple row of galaxies and pick any one of them as home to observe the velocity-distance relationship, then build the real Hubble diagram yourself from five galaxy clusters.',
            footerTags:  ['Hubble Constant', 'Expanding Universe', 'Big Bang'],
            to:          '/earthandspace/hubbles-law-explorer',
            thumb:       '/HubblesLawExplorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Cosmology', 'Interactive', '5 of 5'],
            title:       'Big Bang Model',
            description: 'Follow the universe from the Big Bang to today through every stage of the Regents model: watch a patch of space cool and build atoms, see the universe grow, and look out from the Milky Way to the cosmic microwave background.',
            footerTags:  ['Big Bang', 'CMB', 'Expanding Universe'],
            to:          '/earthandspace/big-bang-model',
            thumb:       '/big_bang_model_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Scale', 'Interactive'],
            title:       'Orders of Magnitude',
            description: 'Start at a four-square game at North Shore High School and zoom by factors of ten: out past the Moon, Sun, planets and stars to the edge of the observable universe, or in through a grain of quartz sand to a single proton.',
            footerTags:  ['Scientific Notation', 'Scale', 'Light-Year'],
            to:          '/earthandspace/orders-of-magnitude',
            thumb:       '/orders_of_magnitude_thumbnail.png',
            status:      'live',
          },
        ],
      },
    ],
  },

  // ── Meteorology & Climate ────────────────────────────────────────────────────────
  {
    key:    'meteor',
    label:  'Meteorology & Climate',
    accent: ACCENT.meteor,
    subgroups: [
      {
        key:   'weather-maps',
        label: 'Weather Maps & Fronts',
        cards: [
          {
            tags:        ['Air Masses', 'Fronts', 'Interactive'],
            title:       'Air Masses',
            description: 'See where air masses form on a world map of real temperatures and dew points, follow them across North America as fronts appear where they meet, ride along as lakes, mountains and oceans change them, and replay the January 2014 arctic outbreak.',
            footerTags:  ['Source Regions', 'Air-Mass Modification'],
            to:          '/earthandspace/air-masses',
            thumb:       '/air_masses_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Polar Jet Stream', 'Interactive'],
            title:       'The Jet Stream',
            description: 'Explore how the polar jet stream is created by thermal gradients and how the position of ridges and troughs influence weather across North America. Adjust its amplitude, wavelength, and trough/ridge position and toggle between summer and winter',
            footerTags:  ['Polar Jet Stream', 'Upper-Level Winds'],
            to:          '/earthandspace/jet-stream',
            thumb:       '/JetStream_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Fronts', 'Air Masses', 'Interactive'],
            title:       'Anatomy of a Front',
            description: 'Watch cold, warm, stationary, and occluded boundaries in cross-section while a single weather station traces out its own temperature, dewpoint, pressure, and wind record as the front passes overhead.',
            footerTags:  ['Cold & Warm Fronts', 'Frontal Lifting'],
            to:          '/earthandspace/fronts-cross-section',
            thumb:       '/FrontsCrossSection_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Surface Analysis', 'Interactive'],
            title:       'Find the Front',
            description: 'Use temperature, dewpoint, wind, and isobar clues across a surface weather map to draw where you think each frontal boundary lies, and check to see how well your front separates the air masses. Three maps to try.',
            footerTags:  ['Surface Analysis', 'Air Masses'],
            to:          '/earthandspace/fronts-map-analysis',
            thumb:       '/FrontsAnalysis_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Weather Map Symbols', 'Interactive'],
            title:       'Station Model Builder',
            description: 'Click any part of a station model and change it — every 2026 ESSRT weather symbol, the four pressure-trend symbols, wind barbs you can drag, and a live decode of the pressure codes.',
            footerTags:  ['Station Models', 'Weather Maps'],
            to:          '/ESSRT_18?step=build',
            thumb:       '/station_model_builder_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Bermuda High', 'Hurricanes', 'Interactive'],
            title:       'Hurricane Steering Currents',
            description: 'Explore how upper-level atmospheric flow guides hurricane tracks — visualize how Bermuda High placement and strength can influence the path of tropical systems across the Atlantic basin.',
            footerTags:  ['Hurricanes', 'Steering Currents'],
            to:          '/earthandspace/hurricane-steering',
            thumb:       '/HurricaneSteering_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'air-clouds',
        label: 'Air, Clouds & Precipitation',
        cards: [
          {
            tags:        ['Air Density', 'Interactive'],
            title:       'Atmospheric Density',
            description: 'Release a parcel of warm or humid air and weigh a cubic meter of it against the air around it, lift the divider between two air masses, and watch highs and lows form over warm and cool ground.',
            footerTags:  ['Air Density', 'Air Pressure', 'Air Masses'],
            to:          '/earthandspace/atmospheric-density',
            thumb:       '/atmospheric_density_thumbnail.png',
            status:      'live',
          },
          {
            tags: ['Clouds', 'Humidity', 'Interactive'],
            title: 'Cloud Formation Lab',
            description: 'Fill beakers of air at different temperatures, spin a sling psychrometer and read the ESSRT charts, then lift a parcel of air until it cools to its dew point and a cloud forms.',
            footerTags: ['Dew Point', 'Relative Humidity', 'Cloud Base'],
            to: '/earthandspace/cloud-formation-lab',
            accentVar: '--accent',
            thumb: 'cloud_formation_lab_thumbnail.png',
            status: 'live',
          },
          {
            tags:        ['Precipitation Types', 'Fronts', 'Interactive'],
            title:       'Snow, Sleet & Freezing Rain',
            description: 'Drop a snowflake through a temperature profile and watch it melt, refreeze or stay frozen on the way down — then follow an advancing warm front as Philadelphia, New York, Islip, Hartford and Albany change from snow to sleet to freezing rain to rain.',
            footerTags:  ['Thermal Profiles', 'Warm Fronts'],
            to:          '/earthandspace/snow-sleet-freezing-rain',
            thumb:       '/snow_sleet_freezing_rain_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Contrails', 'Saturation', 'Interactive'],
            title:       'Contrails',
            description: 'Mix hot jet exhaust with frigid air at cruising altitude and see when a contrail forms, why some vanish in seconds while others linger, and how lasting trails spread into sheets of cirrus.',
            footerTags:  ['Mixing Line', 'Ice Saturation'],
            to:          '/earthandspace/contrails',
            thumb:       '/contrails_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Scattering', 'Interactive'],
            title:       'Sky Color',
            description: 'Lower the Sun from noon to twilight and watch the sky change color, then compare a clear Long Island day, the June 2023 wildfire smoke, Mars, and a world with no air.',
            footerTags:  ['Scattering', 'Path Length', 'Sunsets'],
            to:          '/earthandspace/sky-color',
            thumb:       '/sky_color_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Radiation', 'Clouds', 'Interactive'],
            title:       'Radiational Cooling',
            description: 'Watch infrared escape to space on a clear night and bounce back off clouds, see a calm night build an inversion that wind stirs away, then compare real nights across Long Island and sand, lawn and pavement under the same sky.',
            footerTags:  ['Infrared', 'Cloud Cover', 'Inversions'],
            to:          '/earthandspace/radiational-cooling',
            thumb:       '/radiational_cooling_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Air Density', 'Baseball', 'Interactive'],
            title:       'Homerun Derby Simulator',
            description: 'Step up to the plate and discover how altitude, air density, and temperature determine how far a baseball travels. Hit the ball and watch atmospheric physics decide if it clears the fence — with real MLB stadium dimensions from Fenway to Coors Field.',
            footerTags:  ['Air Density', 'Altitude', 'Atmospheric Physics'],
            to:          '/earthandspace/homerun-derby',
            thumb:       'homerun-derby_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'global-circulation',
        label: 'Global Circulation',
        cards: [
          {
            tags:        ['Atmospheric Circulation', 'Interactive'],
            title:       'The Coriolis Effect',
            description: 'Observe how movement in a rotating frame causes changes in the trajectory of objects travelling over long distances and influences storm circulation patterns.',
            footerTags:  ['Coriolis Effect', 'Rotating Reference Frames'],
            to:          '/earthandspace/coriolis-effect',
            thumb:       '/CoriolisEffect_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Global Circulation', 'Interactive'],
            title:       'Planetary Wind Belts',
            description: 'Drag a latitude marker across either view, release a parcel and watch it close its loop around a Hadley, Ferrel or polar cell. Includes the interactive ESSRT page 19.',
            footerTags:  ['Trade Winds & Westerlies', 'Jet Streams'],
            to:          '/ESSRT_19?step=rot',
            thumb:       '/planetary-wind-belts_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Ocean Circulation', 'Interactive'],
            title:       'Surface Ocean Currents',
            description: 'Watch the real ocean move with NOAA drifting-buoy currents, release your own drifters, see how winds and coastlines build a gyre, and compare coastal climates beside warm and cold currents. Includes the interactive ESSRT page 20.',
            footerTags:  ['Gyres', 'Gulf Stream', 'Coastal Climate'],
            to:          '/ESSRT_20?tab=real',
            thumb:       '/ocean-currents_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['ENSO', 'Ocean–Atmosphere', 'Interactive'],
            title:       'ENSO Cycle Explainer',
            description: 'Interactive simulation of the ocean–atmosphere mechanism behind El Niño and La Niña — from westerly wind burst to Kelvin wave propagation, thermocline response, and Walker Circulation shift. Includes the full ENSO cycle through La Niña.',
            footerTags:  ['El Niño', 'La Niña'],
            to:          '/earthandspace/kelvin-wave-explainer',
            thumb:       '/kelvin_wave_explainer_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'climate',
        label: 'Climate',
        cards: [
          {
            tags:        ['Climographs', 'Real Data', 'Interactive'],
            title:       'Climographs',
            description: 'Monthly temperature and precipitation normals for 300+ U.S. cities. Compare two climates on the same axes, explore Köppen types and temperature ranges on a map, load contrast pairs for each climate factor, or guess a mystery city from its climograph.',
            footerTags:  ['Factors Affecting Climate', 'Köppen Types', 'Mystery City'],
            to:          '/earthandspace/climographs',
            thumb:       '/climographs_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Greenhouse Gases', 'Real Data', 'Interactive'],
            title:       'Greenhouse Gas Tracker',
            description: 'Measured carbon dioxide, methane, nitrous oxide and water vapor from 1979 to this month, with ice-core records back 800,000 years and the heat-trapping effect of each gas.',
            footerTags:  ['Greenhouse Effect', 'Ice Cores', 'Water Vapor'],
            to:          '/earthandspace/greenhouse-gas-tracker',
            thumb:       '/GreenhouseGasExplorer_thumbnail.png',
            status:      'live',
          },
        ],
      },
    ],
  },

  // ── Geology ──────────────────────────────────────────────────────────────────────
  {
    key:    'geology',
    label:  'Geology',
    accent: ACCENT.geology,
    subgroups: [
      {
        key:   'minerals-rocks',
        label: 'Minerals & Rocks',
        cards: [
          {
            tags:        ['Minerals', 'Interactive'],
            title:       'Mineral Properties Lab',
            description: 'Streak, scratch, crack open and test real-looking hand samples, then identify unknowns with the ESSRT mineral flowchart.',
            footerTags:  ['Mineral ID', 'Hardness', 'Cleavage & Fracture'],
            to:          '/earthandspace/mineral-properties-lab',
            thumb:       '/MineralPropertiesLab_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Minerals', 'ESSRT', 'Interactive'],
            title:       'Mineral Identification Key',
            description: 'Key out a mineral one test at a time — luster, hardness against glass, cleavage, streak — with photos of every mineral on the ESSRT flowchart. Includes the interactive ESSRT pages 16–17.',
            footerTags:  ['Mineral ID', 'Flowchart', 'Mohs Scale'],
            to:          '/ESSRT_16_17?tab=key',
            thumb:       '/mineral-identification_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Igneous Rocks', 'Interactive'],
            title:       'Igneous Crystallization Simulator',
            description: 'Explore how cooling rate and magma composition control crystal size and rock texture in igneous systems.',
            footerTags:  ['Crystal Growth', 'Rock Texture'],
            to:          '/igneous',
            thumb:       '/IgneousCrystallization_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Igneous Rocks', 'Interactive'],
            title:       "Bowen's Reaction Series Simulator",
            description: "Visualize how magma cools and minerals crystallize in sequence, tracing both the discontinuous and continuous reaction series to predict igneous rock type.",
            footerTags:  ['Mineral Crystallization', 'Igneous Rocks'],
            to:          '/bowens',
            thumb:       '/BowensReactionSeries_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Metamorphic Rocks', 'Interactive'],
            title:       'Metamorphic Transformation Simulator',
            description: 'Apply heat and pressure to parent rocks and watch mineralogy shift through metamorphic grades — from shale to slate, phyllite, schist, and gneiss.',
            footerTags:  ['Metamorphism', 'Rock Cycle'],
            to:          '/metamorphic',
            thumb:       '/MetamorphicTransformation_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Contact Metamorphism', 'Interactive'],
            title:       'Contact Metamorphism Explorer',
            description: 'Intrude a dike, sill, laccolith or stock into layered sedimentary rock and watch the aureole grow as heat conducts outward.',
            footerTags:  ['Contact Aureole', 'Hornfels', 'Intrusions'],
            to:          '/earthandspace/contact-metamorphism',
            thumb:       '/ContactMetamorphism_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'weathering-erosion',
        label: 'Weathering, Erosion & Deposition',
        cards: [
          {
            tags:        ['Weathering', 'Interactive'],
            title:       'Weathering & the Goldich Series',
            description: "Watch minerals weather away against ESSRT p. 14's Bowen's chart, test freezing water and rain on rock, follow dissolved rock to the sea and a Long Island olivine beach, and grow a soil.",
            footerTags:  ['Goldich Series', 'Weathering', 'Soil'],
            to:          '/earthandspace/weathering',
            thumb:       '/Weathering_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Erosion & Deposition', 'Interactive', '1 of 3'],
            title:       'Sediment Transport',
            description: 'Step the current up in a flume and watch clay, sand, pebbles and boulders start to roll, bounce and ride in suspension — then read the same grains on the velocity vs. grain size chart.',
            footerTags:  ['Stream Velocity', 'Particle Size', 'Erosion'],
            to:          '/earthandspace/sediment-transport',
            thumb:       '/SedimentTransport_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Erosion & Deposition', 'Interactive', '2 of 3'],
            title:       'Deposition & Sorting',
            description: 'Race grains of different size, shape and density down a settling column, build graded beds, then send five floods from the mountains to a lake and watch the deposit sort itself from boulders to clay.',
            footerTags:  ['Vertical Sorting', 'Horizontal Sorting', 'Deltas'],
            to:          '/earthandspace/deposition-sorting',
            thumb:       '/DepositionSorting_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Erosion & Deposition', 'Interactive', '3 of 3'],
            title:       'River Landscapes',
            description: 'Cut a V-shaped mountain valley over 200,000 years and time a float between flags, then watch a meandering river migrate across its floodplain, undercut its banks and leave oxbow lakes behind.',
            footerTags:  ['V-Shaped Valleys', 'Meanders', 'Floodplains'],
            to:          '/earthandspace/river-landscapes',
            thumb:       '/RiverLandscapes_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Glacial Landforms', 'Interactive', '1 of 2'],
            title:       'Building Long Island',
            description: 'Watch the ice sheet push to the Ronkonkoma Moraine 22,000 years ago, pull back to build the Harbor Hill Moraine, leave kettles and Glacial Lake Connecticut behind as it melts, then follow the rising sea into Long Island Sound. Map, cross-section and angled views, plus close-ups of moraines, outwash, kettles and erratics.',
            footerTags:  ['Moraines', 'Ice Sheets', 'Sea Level'],
            to:          '/earthandspace/building-long-island',
            thumb:       '/building_long_island_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Glacial Landforms', 'Interactive', '2 of 2'],
            title:       'Long Island Glacial Terrain',
            description: 'Zoom from the continental shelf down to 1 m lidar to trace the Harbor Hill and Ronkonkoma moraines, the outwash plain, kettles and meltwater channels. Switch to the Landforms view, drop sea level to the last glacial maximum, and draw elevation profiles.',
            footerTags:  ['Moraines', 'Kettles', 'Outwash Plain'],
            to:          '/earthandspace/long-island-glacial-terrain',
            thumb:       '/long_island_glacial_terrain_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'interior-tectonics',
        label: "Earth's Interior & Plate Tectonics",
        cards: [
          {
            tags:         ['Seismic Waves', 'Earth\'s Interior'],
            title:       'Seismic Wave Explorer',
            description: 'Record an earthquake on 72 stations around the globe, read the seismograms, then test models of Earth\'s interior against what the stations recorded.',
            footerTags:   ['Earth\'s Layers', 'Seismology'],
            to:           '/earthandspace/seismic-wave-explorer',
            accentVar:    '--accent',
            thumb:         'seismic_wave_explorer_thumbnail.png',
            status:       'live',
          },
          {
            tags:        ["Earth's Interior", 'Interactive'],
            title:       "Earth's Interior Model",
            description: 'Probe Earth layer by layer from crust to inner core, compare what the layers are made of with how they behave, and see where magma really comes from.',
            footerTags:  ['Lithosphere', 'Asthenosphere', 'Core'],
            to:          '/ESSRT_11',
            thumb:       '/ESSRT_11_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Subduction', 'Interactive'],
            title:       'Subduction Zone Explorer',
            description: 'Simulate the collision of oceanic and continental plates — visualize subduction, trench formation, volcanic arcs, and the geologic features that emerge at convergent boundaries.',
            footerTags:  ['Plate Tectonics', 'Subduction'],
            to:          '/earthandspace/subduction-explorer',
            thumb:       '/SubductionExplorer_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Seafloor Spreading', 'Interactive'],
            title:       'Seafloor Spreading Simulator',
            description: 'Watch new oceanic crust form at mid-ocean ridges as magma upwells, cools, and spreads outward — visualizing the mechanism behind continental drift and magnetic stripe patterns.',
            footerTags:  ['Plate Tectonics', 'Mid-Ocean Ridge'],
            to:          '/earthandspace/seafloor-spreading',
            thumb:       '/SeafloorSpreading_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Plate Tectonics', 'Interactive'],
            title:       'Hotspots & Hotspot Tracks',
            description: 'Find which of the 19 ESSRT hotspots sit on, near or far from a plate boundary, read the dated volcanoes along five hotspot tracks, then watch the Hawaiian–Emperor chain and the Yellowstone track build as the plate moves. Includes the interactive ESSRT page 12.',
            footerTags:  ['Hotspots', 'Plate Motion', 'Hawaiian–Emperor Chain'],
            to:          '/ESSRT_12?tab=hotspots',
            thumb:       '/hotspots_thumbnail.png',
            status:      'live',
          },
        ],
      },
      {
        key:   'geologic-time',
        label: 'Geologic Time',
        cards: [
          {
            tags:        ['Radioactive Decay', 'Interactive'],
            title:       'Radioactive Decay Simulator',
            description: 'Watch atoms of any ESSRT page 12 isotope decay against Earth\'s age, then date real samples — from Ötzi the Iceman to the oldest zircon on Earth — by picking the right clock and reading its decay curve.',
            footerTags:  ['Radiometric Dating', 'Half-Life', 'Isotopes'],
            to:          '/radioactive_decay_simulator',
            thumb:       '/radioactive_decay_simulator_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Radiometric Dating', 'ESSRT', 'Interactive'],
            title:       'Radiometric Dating',
            description: 'The radioactive decay data from ESSRT page 12 — probe any sample age right on the printed table and compare half-lives and dating ranges.',
            footerTags:  ['Half-Life', 'Radiometric Dating', 'Isotopes'],
            to:          '/ESSRT_12?tab=dating',
            thumb:       '/ESSRT_12_thumbnail.png',
            status:      'live',
          },
          {
            tags:        ['Geologic Time', 'ESSRT', 'Interactive'],
            title:       'Geologic History of NY State',
            description: 'Explore ESSRT pages 6–7 interactively with zoom and overlay functions, as well as information about key index fossils.',
            footerTags:  ['Geologic Time', 'Fossils', 'New York State'],
            to:          '/ESSRT_6_7',
            thumb:       '/ESSRT_6_7_thumbnail.png',
            status:      'live',
          },
        ],
      },
    ],
  },

  // ── Review ───────────────────────────────────────────────────────────────────────
  {
    key:    'review',
    label:  'Review',
    accent: ACCENT.review,
    cards: [
      {
        tags:        ['Review', 'Interactive'],
        title:       'Vocabulary',
        description: 'Study each chapter\'s vocabulary with spaced-repetition flashcards, Regents-style fill-in-the-blank, and quick sorting rounds for the words students mix up.',
        footerTags:  ['Flashcards', 'Best Word', 'Which One?'],
        to:          '/earthandspace/vocab',
        thumb:       '/vocab_thumbnail.png',
        status:      'live',
      },
    ],
  },
]

// Section list for the jump nav — derived from SECTIONS so it can never
// drift out of sync with the actual section order/labels/colors above.
const NAV_SECTIONS = SECTIONS.map(({ key, label, accent }) => ({ id: key, label, accent }))

// Every route reachable from this hub, derived from the card data so the site
// header can mark "Earth & Space" active on any of its tool pages (including
// ones outside /earthandspace/*, like /ESSRT_2 or /igneous).
export const EARTH_SPACE_PATHS = new Set(
  SECTIONS.flatMap((s) => [
    ...(s.cards || []),
    ...(s.subgroups || []).flatMap((g) => g.cards || []),
  ]).map((c) => c.to).filter(Boolean)
)

// Denominator for the filter's "n of m" readout — derived, so it can't drift
// as tools are added.
const TOTAL_TOOLS = countCards(SECTIONS)

// ── Page ──────────────────────────────────────────────────────────────────────
export default function EarthAndSpace() {
  // Filter state lives here, not in SectionNav — the nav owns the input, this
  // page owns what a match means for its own card/subgroup shape.
  const [query, setQuery] = useState('')
  const terms           = useMemo(() => parseQuery(query), [query])
  const visibleSections = useMemo(() => filterSections(SECTIONS, terms), [terms])
  const resultCount     = useMemo(() => countCards(visibleSections), [visibleSections])
  // Sections filtered out entirely — their pills dim rather than disappear,
  // so the row keeps a stable width while typing.
  const emptyIds = useMemo(() => {
    const visible = new Set(visibleSections.map((s) => s.key))
    return NAV_SECTIONS.filter((s) => !visible.has(s.id)).map((s) => s.id)
  }, [visibleSections])

  return (
    <div className="page-container">

      <AdRails />

      {/* Hero */}
      <section className="page-hero">

        {/* Hero meta tags — display notice + tool count.
            Top-right of the hero, level with the title. */}
        <HeroMeta toolCount={TOTAL_TOOLS} />

        <p className="page-eyebrow">Astronomy · Meteorology · Geology</p>
        <h1 className="page-title">Earth &amp; Space Science</h1>
        <p style={{
          margin:        '0 0 14px',
          fontFamily:    'var(--font-body)',
          fontSize:      '15px',
          fontWeight:    500,
          color:         'var(--color-text-secondary)',
          letterSpacing: '0.01em',
        }}>
          Created by Josh Timlin <span style={{ color: 'var(--color-text-muted)' }}>·</span> Earth &amp; Space Science teacher <span style={{ color: 'var(--color-text-muted)' }}>·</span> Long Island, NY
        </p>
        <p className="page-intro" style={{ marginBottom: '16px' }}>
          Interactive tools for students and teachers of NY State Earth &amp; Space Science, including explorable versions of the 2026 Reference Tables. Have an idea for a tool, or spot something that looks wrong? I'd genuinely like to hear about it. Send an{' '}
          <a
            href="mailto:josht3113@yahoo.com"
            className="page-intro-link"
          >
            email
          </a>{' '}
          or message me{' '}
          <a
            href="https://x.com/Joshtimlin"
            className="page-intro-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            @Joshtimlin on X
          </a>.
        </p>
        <p className="page-intro">
          Live and historical weather, climate and solar data tools, many of them classroom-ready, are on the main page.
        </p>
        <Link to="/" className="jump-link">
          Jump to Weather &amp; Climate <span className="jump-link-arrow">→</span>
        </Link>
      </section>

      {/* Jump nav + tool filter */}
      <SectionNav
        sections={NAV_SECTIONS}
        query={query}
        onQueryChange={setQuery}
        emptyIds={emptyIds}
        resultCount={resultCount}
        totalCount={TOTAL_TOOLS}
      />

      {resultCount === 0 && (
        <p style={{
          fontFamily: 'var(--font-mono)',
          fontSize:   '13px',
          color:      'var(--color-text-muted)',
          margin:     '0 0 56px',
        }}>
          No tools match &ldquo;{query.trim()}&rdquo;.
        </p>
      )}

      {/* Sections */}
      {visibleSections.map((section) => (
        <Fragment key={section.key}>
        <section id={section.key} style={{ marginBottom: '56px' }}>

          {/* Section header — reuses Home's .sectionLabel so section titles
              match the font/size/weight used for "Live · Updates Continuously" etc. */}
          <h2
            className={styles.sectionLabel}
            style={{ '--section-accent': section.accent }}
          >
            <span className={styles.sectionLabelBar} />
            {section.label}
          </h2>

          {/* Cards grid — either a flat grid, or (for sections with a
              "subgroups" array, e.g. Astronomy) a labeled grid per subgroup,
              still nested under the one section header above. */}
          {section.subgroups
            ? section.subgroups.map((sub, si) => (
                <div
                  key={sub.key}
                  style={{ marginBottom: si < section.subgroups.length - 1 ? '40px' : 0 }}
                >
                  <h3 style={{
                    margin:        '0 0 18px',
                    fontFamily:    'var(--font-mono)',
                    fontSize:      '1rem',
                    fontWeight:    700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color:         'var(--color-text-primary)',
                  }}>
                    {sub.label}
                  </h3>
                  <div className={styles.grid}>
                    {sub.cards.map((card) => (
                      <ToolCard key={card.to} {...card} accent={section.accent} />
                    ))}
                  </div>
                </div>
              ))
            : (
              <div className={styles.grid}>
                {section.cards.map((card) => (
                  <ToolCard key={card.to} {...card} accent={section.accent} />
                ))}
              </div>
            )
          }

        </section>
        {section.key === AD_AFTER_SECTION && !query.trim() && (
          <AdUnit slot={AD_SLOT_INLINE} format="horizontal" className={styles.adBreakPlain} />
        )}
        </Fragment>
      ))}

    </div>
  )
}

// ── ToolCard ──────────────────────────────────────────────────────────────────
function ToolCard({ tags, title, description, footerTags, to, thumb, status, accent }) {
  const isSoon   = status === 'soon'
  // Resolve the accent to a usable CSS color string (handles both CSS vars and hex)
  const accentColor = accent

  // Build color-mix expressions — works for both var(--x) and #hex in modern browsers
  const accentBg     = `color-mix(in srgb, ${accentColor} 12%, transparent)`
  const accentBorder = `color-mix(in srgb, ${accentColor} 30%, transparent)`

  const inner = (
    <article
      className={`${styles.card} ${isSoon ? styles.cardSoon : ''}`}
      style={{ '--card-accent': isSoon ? 'var(--color-border)' : accentColor }}
    >

      {/* Accent stripe */}
      <div
        className={styles.cardAccent}
        style={{ background: isSoon ? 'var(--color-border)' : accentColor }}
      />

      {/* Tags */}
      <div style={{ display: 'flex', gap: '6px', marginBottom: '12px', flexWrap: 'wrap' }}>
        {tags.map((t) => (
          <span
            key={t}
            className={styles.cardTag}
            style={{
              color:      isSoon ? 'var(--color-text-muted)' : accentColor,
              background: isSoon ? 'transparent'             : accentBg,
              border:     `0.5px solid ${isSoon ? 'var(--color-border)' : accentBorder}`,
            }}
          >
            {t}
          </span>
        ))}
      </div>

      {/* Body */}
      <h2 className={styles.cardTitle}>{title}</h2>
      <p className={styles.cardDesc}>{description}</p>

      {/* Thumbnail */}
      {thumb && (
        <div style={{
          position:     'relative',
          marginTop:    '16px',
          borderRadius: 'var(--radius-sm)',
          overflow:     'hidden',
          height:       '90px',
        }}>
          <img
            src={thumb}
            alt={`${title} preview`}
            style={{
              width: '100%', height: '100%', objectFit: 'cover',
              objectPosition: 'center 30%', display: 'block', opacity: 0.75,
            }}
          />
          <div style={{
            position:   'absolute',
            inset:       0,
            background: 'linear-gradient(to bottom, transparent 40%, var(--color-surface) 100%)',
          }} />
        </div>
      )}

      {/* Footer */}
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
