// Data for the Teachers page (/teachers). Keyed by the card `to` routes in
// earthSpaceTools.js, so the page's topic lists stay in sync with the hub.

// Tools with a black & white print download (⎙ Print PDF or print sheet).
// Add a route here when a tool gets one.
export const PRINT_ROUTES = new Set([
  '/earthandspace/suns-path',
  '/earthandspace/kepler-law2-areas',
  '/earthandspace/kepler-law1-ellipses',
  '/earthandspace/turning-sky',
  '/earthandspace/coriolis-effect',
  '/earthandspace/tracking-the-moon',
  '/earthandspace/eclipse-explorer',
  '/earthandspace/moon-phase-simulator',
  '/earthandspace/angle-of-insolation',
  '/earthandspace/kepler-law3-periods',
  '/earthandspace/seasons-explorer',
  '/earthandspace/tidal-rhythm',
  '/earthandspace/kepler-triangulation',
  '/earthandspace/planetary-retrograde',
  '/earthandspace/orders-of-magnitude',
  '/earthandspace/hr-diagram',
  '/earthandspace/hubbles-law-explorer',
  '/earthandspace/inverse-square-law',
  '/earthandspace/hurricane-climatology',
  '/earthandspace/earths-energy-budget',
  '/earthandspace/tornado-climatology',
  '/earthandspace/contact-metamorphism',
  '/earthandspace/spectral-fingerprint-lab',
  '/earthandspace/air-masses',
  '/earthandspace/jet-stream',
  '/earthandspace/fronts-map-analysis',
  '/earthandspace/seafloor-spreading',
  '/earthandspace/snow-sleet-freezing-rain',
  '/earthandspace/atmosphere-layers',
  '/earthandspace/sea-land-breezes',
  '/earthandspace/urban-heat-island',
  '/earthandspace/fronts-cross-section',
  '/earthandspace/long-island-glacial-terrain',
  '/earthandspace/shake-table',
  '/earthandspace/subduction-explorer',
  '/earthandspace/water-budget',
  '/earthandspace/carbon-cycle',
  '/earthandspace/climographs',
  '/earthandspace/cloud-formation-lab',
  '/ESSRT_18?step=build',
  '/earthandspace/building-long-island',
  '/earthandspace/sand-dunes',
  '/earthandspace/deposition-sorting',
  '/earthandspace/river-landscapes',
  '/earthandspace/planet-rotation',
])

// Tools with a lab mode → the standalone file it opens in. Lab mode is read
// from the file's own query string, so the link goes to the file directly.
export const LAB_FILES = {
  '/earthandspace/seasons-explorer':         'seasons-explorer.html',
  '/earthandspace/spectral-fingerprint-lab': 'spectral-fingerprint-lab.html',
  '/earthandspace/doppler-shift-explorer':   'doppler-shift-explorer.html',
  '/earthandspace/core-furnace':             'core-furnace.html',
  '/earthandspace/hubbles-law-explorer':     'hubbles-law-explorer.html',
  '/earthandspace/big-bang-model':           'big-bang-model.html',
  '/earthandspace/fronts-map-analysis':      'fronts-map-analysis.html',
  '/earthandspace/tornado-climatology':      'tornado-climatology.html',
  '/earthandspace/carbon-cycle':             'carbon-cycle.html',
  '/earthandspace/water-budget':             'water-budget.html',
  '/earthandspace/climate-trends':           'climate-trends.html',
  '/earthandspace/sediment-transport':       'sediment-transport.html',
  '/earthandspace/deposition-sorting':       'deposition-sorting.html',
  '/earthandspace/river-landscapes':         'river-landscapes.html',
  '/earthandspace/sand-dunes':               'sand-dunes.html',
}

// Hosts the site loads from, for the note teachers forward to IT.
export const IT_HOSTS = {
  libraries: [
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'cdn.jsdelivr.net',
    'cdnjs.cloudflare.com',
    'cdn.plot.ly',
  ],
  data: [
    'api.weather.gov',
    'api.tidesandcurrents.noaa.gov',
    'api.water.noaa.gov',
    'data.rcc-acis.org',
    'mesonet.agron.iastate.edu',
    'api.open-meteo.com',
    'api.helioviewer.org',
    'josht3113.github.io',
    'raw.githubusercontent.com',
  ],
}
