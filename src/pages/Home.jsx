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
const AD_SLOT_INLINE  = '5331535145'
const AD_AFTER_SECTION = 'climatology'

// ── Section & card data ───────────────────────────────────────────────────────
// To add a card: drop a new object into the cards array of the right section.
// To add a section: add a new object to SECTIONS.
//
// Accent lives on the SECTION, not the card — every card in a section takes
// the section's accentVar, so a card can't drift to a stale color when it
// moves between sections.
//
// `slow: true` marks a card whose tool does a long live data fetch (~30 s);
// the card shows a small load-time marker.
//
// Station climatology (Climatology & Records / Precipitation) shares one
// accent. `pulse: true` puts the green live dot on a section heading — Live
// and Maps, the two sections whose tools all update continuously.

const SECTIONS = [
  {
    id:        'live',
    label:     'Live  ·  Updates Continuously',
    navLabel:  'Live',
    accentVar: '--accent-live',
    pulse:     true,
    cards: [
      {
        tags:       ['US Cities', 'Updates Continuously'],
        title:      'Current Conditions in Context',
        description:'Live observations for any US station, mapped with its neighbours and decoded from the raw METAR into a station model, set against its own climate record: how unusual this hour, this day and this season are, with recent weather, the forecast, and the sky.',
        footerTags: ['Now', 'Context', 'Recent', 'Forecast', 'Sun & Moon'],
        to:         '/current-conditions',
        thumb:      '/current-conditions_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'Monthly Heatmaps',
        description:'Hour-by-hour temperature, dewpoint, wind, clouds, and anomalies for any month at any US ASOS station. Streams live data for the current month.',
        footerTags: ['Temp', 'Dewpoint', 'Wind', 'Clouds', 'Anomalies'],
        to:         '/temp-heatmap-monthly',
        thumb:      '/OG_Monthly_Heatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'Annual Heatmaps',
        description:'Full-year hourly temperature and weather patterns at a glance — 366 days × 24 hours in a single view. Grows in real time through the current year.',
        footerTags: ['Temp', 'Dewpoint', 'Wind', 'Clouds', 'Anomalies'],
        to:         '/temp-heatmap-annual',
        thumb:      '/OG_Annual_Heatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'Monthly Precipitation Heatmap',
        description:'Hourly liquid-equivalent precipitation for any month and station. Streams live data for the current month.',
        footerTags: ['Hourly Precip', 'Daily Totals', 'Live'],
        to:         '/precip-heatmap-monthly',
        thumb:      '/precip_heatmap_monthly_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'Annual Precipitation Heatmap',
        description:'Full-year hourly precipitation grid with daily totals and monthly accumulated totals per hour of day. Live through the current year.',
        footerTags: ['Hourly Precip', 'Annual Total', 'Live'],
        to:         '/precip-heatmap-annual',
        thumb:      '/precip_heatmap_annual_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Daily'],
        title:      'Meteorological Seasons',
        description:'Meteorological seasons explores the stochastic way in which the seasons unfold each year at various US locations. Updates daily.',
        footerTags: ['Seasons', 'Trends', 'Calendars'],
        to:         '/seasons',
        thumb:      '/Seasons_thumbnail.png',
      },
      {
        tags:       ['Cape May–Boston', 'Updates Continuously'],
        title:      'Tide Watch',
        description:'Live water levels and storm surge at 15 tide gauges from Cape May to Boston, with every major coastal flood ranked against each gauge\'s full record.',
        footerTags: ['Water Level', 'Storm Surge', 'Flood Stages', 'Records'],
        to:         '/tide-watch',
        thumb:      '/TideWatch_thumbnail.png',
      },
    ],
  },
  {
    id:        'maps',
    label:     'Maps',
    navLabel:  'Maps',
    accentVar: '--accent-live',
    pulse:     true,
    cards: [
      {
        tags:       ['Surface Obs', 'Updates Hourly'],
        title:      'Surface Map',
        description:'Live station observations for the nation, nine regions or the Tri-State: station models, temperature, dewpoint, pressure and gusts as points or contoured maps, with 3- to 24-hour changes, 24-hour highs, lows and peak gusts, radar and the last 12 hours.',
        footerTags: ['Station Model', 'Isotherms', 'Live Obs'],
        to:         '/surface-map',
        thumb:      '/SurfaceMap_thumbnail.png',
      },
      {
        tags:       ['Surface Maps', 'Updates Hourly'],
        title:      'Surface Analysis Builder',
        description:'Draw your own fronts and pressure centers over moving HRRR winds, with switchable temperature, dewpoint, pressure and wind backgrounds, the NWS surface analysis, stations, radar, and 18 forecast hours.',
        footerTags: ['Fronts', 'Wind', 'HRRR', 'NWS Fronts', 'Forecast'],
        to:         '/surface-analysis',
        thumb:      '/SurfaceAnalysis_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Every 6 Hours'],
        title:      'Back Trajectories',
        description:'Where the air arriving at about 290 U.S. cities came from: 24- to 120-hour back trajectories at three heights, with ensemble uncertainty, for every 3 hours of the past week plus tomorrow.',
        footerTags: ['GFS', 'Ensemble', 'Air Mass Origin'],
        to:         '/back-trajectories',
        thumb:      '/BackTrajectories_thumbnail.png',
      },
      {
        tags:       ['North America', 'Updates Every 3 Hours'],
        title:      'Storm Tracks',
        description:'The significant low-pressure systems that have crossed the lower 48 since 2003. Filter by region, origin and strength, ride along with any storm as it forms, deepens and moves, and see how nor\'easters passing the benchmark played out at any station.',
        footerTags: ['Low Pressure', 'Nor\'easters', 'Bombs'],
        to:         '/storm-tracks',
        thumb:      '/StormTracks_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Daily'],
        title:      'US Season Map',
        description:'Every US station on one map, colored by its season each day of this season year. Play the year, spot days that are rare for the date, and click a city for its full analysis.',
        footerTags: ['Seasons', 'Map', 'Animation'],
        to:         '/season-map',
        thumb:      '/SeasonMap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Daily'],
        title:      'Record Watch',
        description:'Every long-term US station on one map, lit up wherever a high, low, rain or snow total, or streak ranks in the top 3 of its own record. Step through the last 30 days and open any value in the Record Explorer or Streak Tracker.',
        footerTags: ['Records', 'Map', 'Streaks', 'Animation'],
        to:         '/record-watch',
        thumb:      '/RecordWatch_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Daily'],
        title:      'US Snow Map',
        description:'The 1991–2020 chance of snowfall or snow on the ground for every day from September to June at US stations, and this season\'s snow day by day, to date against normal and ranked, and the first snow of the season. Play the season and click a city for its full snow frequency.',
        footerTags: ['Snow', 'Map', 'Normals', 'Anomalies', 'Animation'],
        to:         '/snow-map',
        thumb:      '/SnowMap_thumbnail.png',
      },
      {
        tags:       ['US Cities', '1998–2025'],
        title:      'US Weather Hours Map',
        description:'How many hours a year each US station spends in thunder, snow, smoke, dense fog, heat, cold, humidity, wind and more. Step through the months and the hours of the day, see when each place peaks, pick any year since 1998, and click a city for its hours by month, by hour and by year.',
        footerTags: ['Map', 'Climatology', 'Animation'],
        to:         '/weather-hours-map',
        thumb:      '/WeatherHoursMap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'US Sunshine Map',
        description:'How much of a clear sky\'s sunlight actually reached the ground across the lower 48, from GOES-19 scans every 10 minutes: today so far, any recent day, the month or season to date, and the 1998–2024 normal at each station. Play today\'s clouds and click a city for its day.',
        footerTags: ['Sunshine', 'Satellite', 'Map', 'Normals', 'Animation'],
        to:         '/sunshine-map',
        thumb:      '/SunshineMap_thumbnail.png',
      },
    ],
  },
  {
    id:        'climatology',
    label:     'Climatology & Records',
    navLabel:  'Climatology',
    accentVar: '--accent-hourly',
    cards: [
      {
        tags:       ['US Cities', 'Updates Daily'],
        title:      'Climate Record Explorer',
        description:'Rankings, extremes, threshold counts, and first/last dates for 500+ U.S. stations from daily records and hourly observations — any statistic, any season or date range, with ENSO phase, season-so-far and hour-of-day views.',
        footerTags: ['Temperature', 'Precip', 'Snow', 'Hourly', 'ENSO'],
        to:         '/climate-explorer',
        thumb:      '/ClimateExplorer_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Hourly'],
        title:      'Streak Tracker',
        description:'Active streaks and all-time records for U.S. cities, hourly or daily — heat, humidity, cloud, wind, rain and snow, ranked against every streak since records began.',
        footerTags: ['Temperature', 'Humidity', 'Sky', 'Wind', 'Precip'],
        to:         '/streak-tracker',
        thumb:      '/StreakTracker_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Any City'],
        title:      'Daily Temperature Climatology',
        description:'Normals, typical ranges and records for every day of the year at 400+ ThreadEx stations, with any year’s daily highs and lows laid over them and a decade-by-decade count of standing records.',
        footerTags: ['Normals 1991–2020', 'Records', 'Any Year'],
        to:         '/temperature-climatology',
        thumb:      '/TemperatureClimatology_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Frequency'],
        title:      'Temperature Frequency',
        description:'Distribution of temperatures at various US cities across years, months, and seasons. Turn on current conditions for context.',
        footerTags: ['Annual', 'Seasonal', 'Monthly'],
        to:         '/temp-frequency',
        thumb:      '/TempFrequency_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Temp Frequencies'],
        title:      'Temperature Threshold Heatmap',
        description:'Probability of hourly temperatures meeting or exceeding key hot and cold thresholds at various US cities.',
        footerTags: ['Temperature', 'Climatology'],
        to:         '/temp-threshold-heatmap',
        thumb:      '/TempThresholdHeatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Any City'],
        title:      'Daily Dewpoint Climatology',
        description:'Average, typical-range and record daily max and min dewpoints for every day of the year at 370+ U.S. airports, with any year laid over them and a decade-by-decade count of standing records.',
        footerTags: ['ASOS Hourly', 'Records', 'Any Year'],
        to:         '/dewpoint-climatology',
        thumb:      '/DewpointClimatology_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Frequency'],
        title:      'Dewpoint Frequency',
        description:'Distribution of dewpoint temperatures at various US cities across years, months, and seasons. Turn on current conditions for context.',
        footerTags: ['Annual', 'Seasonal', 'Monthly'],
        to:         '/dewpoint-frequency',
        thumb:      '/DewpointFrequency_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Dewpoint'],
        title:      'Dewpoint Threshold Heatmap',
        description:'Monthly frequency of days meeting or exceeding key dewpoint thresholds at various US cities.',
        footerTags: ['Dewpoint', 'Climatology'],
        to:         '/dewpoint-threshold-heatmap',
        thumb:      '/DewptThresholdHeatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Wind Speed'],
        title:      'Wind by Hour Heatmap',
        description:'Heatmap of wind speed by hour of day across the full climatological record for various US cities.',
        footerTags: ['Wind Speed', 'Seasonal Pattern', 'Diurnal Pattern'],
        to:         '/wind-hour-heatmap',
        thumb:      '/WindHourHeatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Wind'],
        title:      'Wind Threshold Heatmap',
        description:'Probability of sustained and gust wind speeds meeting or exceeding key thresholds by hour and day of year.',
        footerTags: ['Wind', 'Climatology'],
        to:         '/wind-threshold-heatmap',
        thumb:      '/WindThresholdHeatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Updates Monthly'],
        title:      'Cloud Cover Explorer',
        description:'Long-term overcast-sky frequency for any U.S. city — a decades-long trend line and a month-by-month heatmap built from hourly ASOS sky-condition observations.',
        footerTags: ['Overcast Frequency', 'Trend', 'Heatmap'],
        to:         '/cloud-cover-explorer',
        thumb:      '/CloudCoverExplorer_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Fog'],
        title:      'Fog Climatology Heatmap',
        description:'Monthly and seasonal frequency of fog events at various US cities.',
        footerTags: ['Fog Days', 'Climatology'],
        to:         '/fog-heatmap',
        thumb:      '/FogHeatmap_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Pressure'],
        title:      'Sea Level Pressure Heatmap',
        description:'Climatological mean sea level pressure by hour and day of year. Individual years are much more interesting with this one.',
        footerTags: ['SLP', 'Seasonal Cycle', 'Diurnal Signal'],
        to:         '/slp-heatmap',
        thumb:      '/SLP_Heatmap_thumbnail.png',
        slow:       true,
      },
      {
        tags:       ['Northeast', 'Updates Daily'],
        title:      'Fall Foliage',
        description:'Canopy greenness and redness from tower cameras at 16 Northeast forests and cities, this autumn plotted against every autumn on record.',
        footerTags: ['PhenoCam Network', 'Peak Color', 'Greendown'],
        to:         '/fall-foliage',
        thumb:      '/FallFoliage_thumbnail.png',
      },
    ],
  },
  {
    id:        'precipitation',
    label:     'Precipitation & Snow',
    navLabel:  'Precip & Snow',
    accentVar: '--accent-hourly',
    cards: [
      {
        tags:       ['US Cities', 'Annual Precipitation'],
        title:      'U.S. Annual Precipitation',
        description:'Year-by-year total precipitation for select U.S. cities — visualizing wet and dry years against long-term averages and percentile ranges.',
        footerTags: ['Annual Totals', 'Percentiles', 'Multi-City'],
        to:         '/us-precip-years',
        thumb:      '/US_annual_precipitation_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Seasonal Snowfall'],
        title:      'U.S. Seasonal Snowfall',
        description:'Season-by-season snowfall totals for select U.S. cities — comparing individual winters against climatological averages and long-term trends.',
        footerTags: ['Seasonal Totals', 'Multi-City', 'Trends'],
        to:         '/us-snow-seasons',
        thumb:      '/US_seasonal_snowfall_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Snowfall'],
        title:      'Snowfall Season Window',
        description:'First and last snowfall and snow-cover dates for 370+ US stations — every snow day of every season, the odds by date, and where this season stands.',
        footerTags: ['First Snow', 'Last Snow', 'Snow Cover', 'Odds by Date'],
        to:         '/snowfall-season-window',
        thumb:      '/snowfall_season_window_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Snowfall'],
        title:      'Snow Frequency',
        description:'The daily chance of snowfall and snow on the ground for 370+ US stations — compare periods or cities, and see how each decade\'s snow season has shifted.',
        footerTags: ['Daily Chance', 'Compare', 'By Decade', 'Snow Cover'],
        to:         '/snow-frequency',
        thumb:      '/snowfall_frequency_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Rain vs Snow'],
        title:      'Winter Precipitation Types',
        description:'Rain vs. snow days each winter, total winter snowfall trends, and how the size of major snowstorms has shifted by decade.',
        footerTags: ['Rain vs Snow Days', 'Storm Size by Decade', 'Trends'],
        to:         '/winter-precip-types',
        thumb:      '/winter_precip_types_thumbnail.png',
      },
      {
        tags:       ['US Cities', 'Winter Climo'],
        title:      'Winter Precipitation Heatmap',
        description:'Heatmap of winter precipitation types and totals at various US cities.',
        footerTags: ['Snow', 'Sleet', 'Freezing Rain', 'Climatology'],
        to:         '/winter-precip-heatmap',
        thumb:      '/WinterPrecipHeatmap_thumbnail.png',
      },
    ],
  },
  {
    id:        'enso-tropics',
    label:     'ENSO & Tropics',
    navLabel:  'ENSO & Tropics',
    accentVar: '--accent-enso',
    cards: [
      {
        tags:       ['ENSO', 'Updates Daily'],
        title:      'Pacific SST Anomaly Map',
        description:'Daily, 7-day and monthly sea surface temperature anomalies across the tropical Pacific since 1981, with the equatorial subsurface, a Hovmöller view and Niño indices.',
        footerTags: ['OISST', 'Niño 3.4', 'Hovmöller', 'Subsurface'],
        to:         '/pacific-sst-map',
        thumb:      '/PacificSstMap_thumbnail.png',
      },
      {
        tags:       ['ENSO History', 'El Niño / La Niña'],
        title:      'ENSO History',
        description:'Every El Niño and La Niña since 1870 on NOAA\'s Relative Oceanic Niño Index — the current event ranked against the record, with CPC\'s official outlook, event types and the long view.',
        footerTags: ['RONI', 'CPC Outlook', '1870–Present'],
        to:         '/enso-heatmap',
        thumb:      '/ENSO_Heatmap_thumbnail.png',
      },
      {
        tags:       ['ENSO History', 'El Niño / La Niña'],
        title:      'ENSO Analog Spaghetti',
        description:'Every El Niño and La Niña since 1870 on one 30-month window with the current event on top — the closest analogs, where they went next, and what followed the next winter.',
        footerTags: ['RONI', 'Analogs', 'Next Winter', '1870–Present'],
        to:         '/enso-spaghetti',
        thumb:      '/enso-analog-spaghetti_thumbnail.png',
      },
      {
        tags:       ['ENSO Phase Comparisons', 'US Cities'],
        title:      'ENSO Winter Analysis',
        description:'Snowfall and winter temperatures across various US cities, stratified by El Niño, La Niña, and neutral ENSO phases.',
        footerTags: ['ENSO', 'Snowfall', 'Temp'],
        to:         '/enso',
        thumb:      '/ENSOThumbnail.png',
      },
      {
        tags:       ['ENSO Phase Comparisons', 'Tropical Cyclones'],
        title:      'Tropical Cyclones ENSO Phase Comparison',
        description:'Atlantic and Eastern Pacific hurricane activity by ENSO phase — named storms, hurricane days, and ACE from 1851 onward.',
        footerTags: ['Atlantic', 'East Pacific', 'ACE', 'ENSO'],
        to:         '/hurricanes',
        thumb:      '/ENSOhurricanesThumbnail.png',
      },
      {
        tags:       ['Tropical Cyclones', 'Updates Daily'],
        title:      'Tropical ACE Tracker',
        description:'Cumulative Accumulated Cyclone Energy for every basin, each season plotted against the whole satellite-era record and against its closest analog seasons.',
        footerTags: ['All Basins', 'Global', 'ACE', 'Analogs'],
        to:         '/tropical-ace',
        thumb:      '/TropicalACE_thumbnail.png',
      },
    ],
  },
  {
    id:        'global',
    label:     'Global Climate & Sea Ice',
    navLabel:  'Global',
    accentVar: '--accent-climate',
    cards: [
      {
        tags:       ['Global', 'Updates Daily'],
        title:      'Global Temperature in Context',
        description:'Every day of the ERA5 record, 1940 to present, layered on one calendar with daily warming stripes and an annual view — see exactly how today compares against 86 years of history, colorable by El Niño / La Niña phase.',
        footerTags: ['ERA5 Reanalysis', 'ENSO Phase', '1940–Present'],
        to:         '/global-temperature-context',
        thumb:      '/GlobalTemperatureContext_thumbnail.png',
      },
      {
        tags:       ['Global', 'Updates Monthly'],
        title:      'Global Cloud Cover',
        description:'Total, low, mid and high cloud from ERA5, 1979 to present — the global record by region, anomaly and trend maps for any year or month, and which latitudes are gaining or losing cloud.',
        footerTags: ['ERA5 Reanalysis', 'Low · Mid · High', '1979–Present'],
        to:         '/global-cloud-cover-trend',
        thumb:      '/GlobalCloudCover_thumbnail.png',
      },
      {
        tags:       ['Arctic', 'Antarctic', 'Global', 'Daily'],
        title:      'Sea Ice Explorer',
        description:'Arctic, Antarctic and global sea ice — rank every day against the record, project the coming maximum or minimum, see which seas are behind on a regional map, and put today in a record reaching back to 1850.',
        footerTags: ['NSIDC', 'Regions', 'Since 1850'],
        to:         '/seaice-extent-explorer',
        thumb:      '/SeaIceExplorer_thumbnail.png',
      },
      {
        tags:       ['Sea Ice Area', 'Arctic / Antarctic'],
        title:      'Sea Ice Extent Heatmap',
        description:'Every month since 1979 in one grid — toggle between anomaly and raw extent to see the long-term Arctic and Antarctic changes at a glance.',
        footerTags: ['Sea Ice', 'Arctic ⇄ Antarctic'],
        to:         '/seaice-heatmap',
        thumb:      '/SeaiceHeatmap_thumbnail.png',
      },
      {
        tags:       ['Arctic', 'Daily'],
        title:      'Sea Ice Volume Explorer',
        description:'Daily Arctic sea ice volume and thickness since 1979 — rank every day against the record, track annual extremes, split each year’s missing volume into thinner ice versus less ice, and trace extent and volume together.',
        footerTags: ['PIOMAS', 'Thinner or Smaller?', 'Extent vs Volume'],
        to:         '/seaice-volume-explorer',
        thumb:      '/SeaIceVolumeExplorer_thumbnail.png',
      },
      {
        tags:       ['Arctic', 'Monthly'],
        title:      'Sea Ice Volume Heatmap',
        description:'Every month since 1979 in one grid — volume, thickness or daily growth and melt, with per-month trends over the full record or from 2010.',
        footerTags: ['PIOMAS', 'Anomaly ⇄ Raw', 'Trend Window'],
        to:         '/seaice-volume-heatmap',
        thumb:      '/SeaIceVolumeHeatmap_thumbnail.png',
      },
      {
        tags:       ['NOAA GML', 'ERA5', 'Monthly'],
        title:      'Greenhouse Gas Tracker',
        description:'CO₂, methane, nitrous oxide and water vapor, month by month — growth rates colored by ENSO, each year’s cycle stacked, ice cores back 800,000 years, plus radiative forcing and 19 other gases.',
        footerTags: ['Big Three + H₂O', 'Ice Cores', 'Radiative Forcing'],
        to:         '/greenhouse-gas-tracker',
        thumb:      '/GreenhouseGasExplorer_thumbnail.png',
      },
    ],
  },
  {
    id:        'solar',
    label:     'Solar',
    navLabel:  'Solar',
    accentVar: '--accent-solar',
    cards: [
      {
        tags:       ['Solar', 'Interactive'],
        title:      'Solar Heatmap Explorer',
        description:'Visualize solar altitude, azimuth, and day length across any latitude and time of year.',
        footerTags: ['All NH Latitudes', 'Solar Altitude', 'Solar Azimuth'],
        to:         '/solar',
        thumb:      '/SolarHeatMap_thumbnail.png',
      },
      {
        tags:       ['Sunrise & Sunset', 'Global Cities', 'Interactive'],
        title:      'Sun Calendar',
        description:'Sunrise, sunset, twilight and golden hour for any city, US station or latitude in any year — switch between clock, standard and solar time, see where each day\'s daylight is gained, map sun angle and insolation across every latitude, and compare two places.',
        footerTags: ['Daylight Band', 'Sun Angle', 'Insolation'],
        to:         '/sun-calendar',
        thumb:      '/SunCalendar_thumbnail.png',
      },
      {
        tags:       ['Solar Activity', 'Live + Historical', 'Interactive'],
        title:      'Solar Output',
        description:'The Sun\'s energy from space to the ground — satellite-measured total irradiance since 1978, how each wavelength changes over the cycle, every step from the Sun to your town, live GOES satellite sunlight for any station against its typical day, and solar forcing beside greenhouse gases.',
        footerTags: ['TSI', 'Live Satellite Sunlight', 'Spectrum', 'Forcing'],
        to:         '/solar-output',
        thumb:      '/SolarOutput_thumbnail.png',
      },
      {
        tags:       ['Solar Activity', 'Live + Historical', 'Interactive'],
        title:      'Solar Wavelengths Viewer',
        description:'Today\'s Sun in X-rays, ultraviolet and visible light — slide a lens or wipe between any two wavelengths, replay the last 24 hours against the live X-ray record, see each wavelength\'s height and temperature in the solar atmosphere, and revisit five past events from a Mercury transit to an X9 flare.',
        footerTags: ['Live SUVI + SDO', 'Solar Flares', 'Coronagraph'],
        to:         '/earthandspace/solar-wavelengths-viewer',
        thumb:      '/SolarWavelengthsViewer_thumbnail.png',
      },
      {
        tags:       ['Solar Activity', 'Interactive'],
        title:      'Solar Sunspot Numbers',
        description:'Monthly sunspot counts since 1749 as an interactive heatmap — watch the ~11-year solar cycle rise and fall through 275 years of the longest continuous scientific record on Earth, and see exactly where Solar Cycle 25 stands today.',
        footerTags: ['Solar Cycle', 'Sunspot Number'],
        to:         '/sunspot-heatmap',
        thumb:      '/SunspotHeatMap_thumbnail.png',
      },
      {
        tags:       ['Solar Activity', 'Interactive'],
        title:      'Sunspot Butterfly Diagram',
        description:"Every sunspot group's latitude since 1874 — watch each solar cycle's bands drift from the mid-latitudes toward the equator, cycle after cycle, in the classic Maunder-style diagram.",
        footerTags: ["Spörer's Law", '1874–Present'],
        to:         '/sunspot-butterfly-diagram',
        thumb:      '/SunspotButterflyDiagram_thumbnail.png',
      },
      {
        tags:       ['Solar Cycle', 'Interactive'],
        title:      'Solar Cycle Progression',
        description:'The sunspot record with a projection of Cycle 25\'s decline, Cycle 25 against every cycle since 1755, spotless days heading toward the next minimum, and a thousand years of solar cycles from tree-ring radiocarbon.',
        footerTags: ['Solar Cycle', 'Spotless Days', 'SILSO + Radiocarbon'],
        to:         '/solar-cycle-progression',
        thumb:      '/SolarCycleProgression_thumbnail.png',
      },
    ],
  },
  {
    id:        'severe-weather',
    label:     'Severe Weather',
    navLabel:  'Severe',
    accentVar: '--accent-severe',
    cards: [
      {
        tags:       ['US Cities', 'Thunderstorm Days'],
        title:      'Thunderstorm Heatmap',
        description:'Monthly frequency of thunderstorm days at various US Cities.',
        footerTags: ['Thunderstorms', 'Climatology'],
        to:         '/thunderstorm-heatmap',
        thumb:      '/ThunderstormHeatmap_thumbnail.png',
      },
      {
        tags:       ['1950–2022', 'Interactive Map'],
        title:      'Tornado Track Explorer',
        description:'Every confirmed tornado track in the NOAA/SPC severe weather database — filter by year, month, and EF rating, and click any track for its full record.',
        footerTags: ['EF Scale', 'Path Data', '68,701 Tracks'],
        to:         '/tornado-track-explorer',
        thumb:      '/TornadoTrackExplorer_thumbnail.png',
      },
      {
        tags:       ['1950–2022', 'Any City'],
        title:      'Tornado History Near You',
        description:'Search any U.S. city or airport station to see every tornado on record within a chosen radius — monthly frequency, strength breakdown, and a full nearby-track log.',
        footerTags: ['Radius Search', 'EF Scale', 'Monthly Frequency'],
        to:         '/tornado-history-near-you',
        thumb:      '/TornadoHistoryNearYou_thumbnail.png',
      },
      {
        tags:       ['1950–2022', 'National Dashboard'],
        title:      'U.S. Tornado Climatology',
        description:'Annual trends, seasonal and time-of-day patterns, state-by-state rankings, and the records that define the historical database — all in one dashboard.',
        footerTags: ['Annual Trend', 'State Rankings', 'Records & Extremes'],
        to:         '/us-tornado-climatology',
        thumb:      '/TornadoClimatology_thumbnail.png',
      },
      {
        tags:       ['1950–2022', 'Outbreak Days'],
        title:      'Tornado Outbreak Explorer',
        description:'Ranked outbreak days, a year-by-year intensity timeline, and a full track-by-track map and sequence for the Super Outbreaks, Palm Sunday, and every other major outbreak in the record.',
        footerTags: ['Outbreak Rankings', 'Sequence Maps', '13 Named Outbreaks'],
        to:         '/tornado-outbreak-explorer',
        thumb:      '/OutbreakExplorer_thumbnail.png',
      },
    ],
  },
]

// Section list for the jump nav — accent comes from the section itself, the
// same value its header and cards use. Pills use the short `navLabel` so all
// eight fit one row (measured: fits at viewports ≥ ~1230px with the filter
// count showing, ≥ ~1160px without); section headings keep the full `label`.
// NOTE: derived from the FULL SECTIONS, not the filtered list — the nav needs
// every pill (dimmed when empty) and a stable accent per section regardless of
// which card happens to match.
const NAV_SECTIONS = SECTIONS.map((section) => ({
  id:     section.id,
  label:  section.navLabel ?? section.label,
  accent: `var(${section.accentVar})`,
}))

// Denominator for the filter's "n of m" readout — derived, so it can't drift
// as tools are added.
const TOTAL_TOOLS = countCards(SECTIONS)

// ── Component ─────────────────────────────────────────────────────────────────
export default function Home() {
  // Filter state lives here, not in SectionNav — the nav owns the input, this
  // page owns what a match means for its own card shape.
  const [query, setQuery] = useState('')
  const terms           = useMemo(() => parseQuery(query), [query])
  const visibleSections = useMemo(() => filterSections(SECTIONS, terms), [terms])
  const resultCount     = useMemo(() => countCards(visibleSections), [visibleSections])
  // Sections filtered out entirely — their pills dim rather than disappear,
  // so the row keeps a stable width while typing.
  const emptyIds = useMemo(() => {
    const visible = new Set(visibleSections.map((s) => s.id))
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

        <p className="page-eyebrow">Weather · Climate · Sun · Water</p>
        <h1 className="page-title">Weather &amp; Climate</h1>
        <p style={{
          margin:        '0 0 14px',
          fontFamily:    'var(--font-body)',
          fontSize:      '15px',
          fontWeight:    500,
          color:         'var(--color-text-secondary)',
          letterSpacing: '0.01em',
        }}>
          Created by Josh Timlin <span style={{ color: 'var(--color-text-muted)' }}>·</span> Meteorologist <span style={{ color: 'var(--color-text-muted)' }}>·</span> Long Island, NY
        </p>
        <p className="page-intro" style={{ marginBottom: '16px' }}>
          Interactive tools for digging into a specific phenomenon, tracking trends in the data, or getting context on what's happening right now. Have an idea for a tool, or spot something that looks wrong? I'd genuinely like to hear about it. Send an{' '}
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
          Curriculum-aligned tools for NY State Earth &amp; Space Science, for classrooms or casual curiosity, have their own page.
        </p>
        <Link to="/earthandspace" className="jump-link">
          Jump to Earth &amp; Space <span className="jump-link-arrow">→</span>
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
      {visibleSections.map((section, i) => (
        <Fragment key={section.id}>
        <section
          id={section.id}
          style={{
            paddingBottom: '2.5rem',
            borderTop: i > 0 ? '0.5px solid var(--color-border)' : 'none',
          }}
        >
          <p
            className={styles.sectionLabel}
            style={{ '--section-accent': `var(${section.accentVar})` }}
          >
            <span className={styles.sectionLabelBar} />
            {section.label}
            {section.pulse && (
              <span className={styles.livePulse} aria-hidden="true" />
            )}
          </p>
          <div className={styles.grid}>
            {section.cards.map((card) => (
              <ToolCard key={card.title} {...card} accentVar={section.accentVar} />
            ))}
          </div>
        </section>
        {section.id === AD_AFTER_SECTION && !query.trim() && (
          <AdUnit slot={AD_SLOT_INLINE} format="horizontal" className={styles.adBreak} />
        )}
        </Fragment>
      ))}

    </div>
  )
}

// ── ToolCard ──────────────────────────────────────────────────────────────────
function ToolCard({ tags, title, description, footerTags, to, accentVar, thumb, status, slow }) {
  const isSoon = status === 'soon'

  const inner = (
    <article
      className={`${styles.card} ${isSoon ? styles.cardSoon : ''}`}
      style={{ '--card-accent': isSoon ? 'var(--color-border)' : `var(${accentVar})` }}
    >

      {/* Accent stripe */}
      <div
        className={styles.cardAccent}
        style={{ background: isSoon ? 'var(--color-border)' : `var(${accentVar})` }}
      />

      {/* Tags (+ load-time marker, right-aligned; wraps below on narrow cards) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '12px' }}>
        {tags.map((t) => (
          <span
            key={t}
            className={styles.cardTag}
            style={{
              color:      isSoon ? 'var(--color-text-muted)' : `var(${accentVar})`,
              background: isSoon ? 'transparent' : `color-mix(in srgb, var(${accentVar}) 12%, transparent)`,
              border:     `0.5px solid ${isSoon ? 'var(--color-border)' : `color-mix(in srgb, var(${accentVar}) 30%, transparent)`}`,
            }}
          >
            {t}
          </span>
        ))}
        {slow && !isSoon && (
          <span
            title="Data fetch may take ~30 seconds"
            style={{
              marginLeft:    'auto',
              alignSelf:     'center',
              fontFamily:    'var(--font-mono)',
              fontSize:      '11px',
              letterSpacing: '0.06em',
              color:         'var(--color-text-muted)',
              whiteSpace:    'nowrap',
            }}
          >
            ~30 s load
          </span>
        )}
      </div>

      {/* Body */}
      <h2 className={styles.cardTitle}>{title}</h2>
      <p className={styles.cardDesc}>{description}</p>

      {/* Thumbnail */}
      {thumb && (
        <div style={{
          position: 'relative', marginTop: '16px',
          borderRadius: 'var(--radius-sm)', overflow: 'hidden', height: '90px',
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
            position: 'absolute', inset: 0,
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
