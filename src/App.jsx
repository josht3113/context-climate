import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Header                      from './components/Header'
import Landing                     from './pages/Landing'
import WeatherAndClimate           from './pages/WeatherAndClimate'
import HourlyData                  from './pages/HourlyData'
import Climate                     from './pages/Climate'
import ENSO                        from './pages/ENSO'
import Seasons                     from './pages/Seasons'
import SeasonMap                   from './pages/SeasonMap'
import RecordWatch                 from './pages/RecordWatch'
import RecordYear                  from './pages/RecordYear'
import SnowMap                     from './pages/SnowMap'
import WeatherHoursMap             from './pages/WeatherHoursMap'
import SunshineMap                 from './pages/SunshineMap'
import LongIslandFromSpace         from './pages/LongIslandFromSpace'
import IspLive                     from './pages/IspLive'
import CurrentConditions           from './pages/CurrentConditions'
import CloudCoverExplorer          from './pages/CloudCoverExplorer'
import PrecipSnow                  from './pages/PrecipSnow'
import NortheastClimate            from './pages/NortheastClimate'
import Hurricanes                  from './pages/Hurricanes'
import TropicalACE                 from './pages/TropicalACE'
import FallFoliage                 from './pages/FallFoliage'
import TideWatch                   from './pages/TideWatch'
import BackTrajectories            from './pages/BackTrajectories'
import StormTracks                 from './pages/StormTracks'
import SunPosition                 from './pages/SunPosition'
import SunCalendar                 from './pages/SunCalendar'
import SunspotHeatmap               from './pages/SunspotHeatmap'
import SolarCycleProgression        from './pages/SolarCycleProgression'
import SunspotButterflyDiagram      from './pages/SunspotButterflyDiagram'
import SolarOutput                  from './pages/SolarOutput'
import Igneous                     from './pages/Igneous'
import ScrollToTop                 from './components/ScrollToTop'
import RouteMeta                   from './components/RouteMeta'
import EarthAndSpace               from './pages/EarthAndSpace'
import Teachers                    from './pages/Teachers'
import Links                       from './pages/Links'
import Bowens                      from './pages/Bowens'
import Metamorphic                 from './pages/Metamorphic'
import SedimentTransport           from './pages/SedimentTransport'
import DepositionSorting           from './pages/DepositionSorting'
import RiverLandscapes             from './pages/RiverLandscapes'
import SandDunes                   from './pages/SandDunes'
import BowensGoldich                from './pages/BowensGoldich'
import Weathering                  from './pages/Weathering'
import ESSRT_8_9_10                from './pages/ESSRT_8_9_10'
import ESSRT_6_7                   from './pages/ESSRT_6_7'
import ESSRT_14                    from './pages/ESSRT_14'
import ESSRT_15                    from './pages/ESSRT_15'
import ESSRT_16_17                 from './pages/ESSRT_16_17'
import ESSRT_18                    from './pages/ESSRT_18'
import ESSRT_19                    from './pages/ESSRT_19'
import ESSRT_20                    from './pages/ESSRT_20'
import ESSRT_2                     from './pages/ESSRT_2'
import ESSRT_3                     from './pages/ESSRT_3'
import ESSRT_5                     from './pages/ESSRT_5'
import ESSRT_11                    from './pages/ESSRT_11'
import ESSRT_12                    from './pages/ESSRT_12'
import RadioactiveDecay            from './pages/radioactive_decay_simulator'
import CloudFormationLab           from './pages/CloudFormationLab'
import SeismicWaveExplorer         from './pages/SeismicWaveExplorer'
import HomerunDerby                from './pages/HomerunDerby'
import CoriolisEffect              from './pages/CoriolisEffect'
import DewpointFrequency           from './pages/DewpointFrequency'
import TempFrequency               from './pages/TempFrequency'
import DewpointFrequencyMonthly    from './pages/DewpointFrequencyMonthly'
import TempFrequencyMonthly        from './pages/TempFrequencyMonthly'
import ClimateExplorer             from './pages/ClimateExplorer'
import WindHourHeatmap             from './pages/WindHourHeatmap'
import SubductionExplorer          from './pages/SubductionExplorer'
import Flapstronaut               from './pages/Flapstronaut'
import DewpointThresholdHeatmap    from './pages/DewpointThresholdHeatmap'
import FogHeatmap                  from './pages/FogHeatmap'
import ThunderstormHeatmap         from './pages/ThunderstormHeatmap'
import WinterPrecipHeatmap         from './pages/WinterPrecipHeatmap'
import SnowfallSeasonWindow        from './pages/SnowfallSeasonWindow'
import SnowFrequency               from './pages/SnowFrequency'
import UsPrecipYears               from './pages/UsPrecipYears'
import UsSnowSeasons               from './pages/UsSnowSeasons'
import WinterPrecipTypes           from './pages/WinterPrecipTypes'
import TempThresholdHeatmap        from './pages/TempThresholdHeatmap'
import StreakTracker               from './pages/StreakTracker'
import SlpHeatmap                  from './pages/SlpHeatmap'
import WindThresholdHeatmap        from './pages/WindThresholdHeatmap'
import TempHeatmapMonthly          from './pages/TempHeatmapMonthly'
import TempHeatmapAnnual           from './pages/TempHeatmapAnnual'
import PrecipHeatmapMonthly        from './pages/PrecipHeatmapMonthly'
import PrecipHeatmapAnnual         from './pages/PrecipHeatmapAnnual'
import EnsoHeatmap                 from './pages/EnsoHeatmap'
import EnsoSpaghetti               from './pages/EnsoSpaghetti'
import KelvinWaveExplainer         from './pages/KelvinWaveExplainer'
import PacificSstMap               from './pages/PacificSstMap'
import GlobalCloudCoverTrend       from './pages/GlobalCloudCoverTrend'
import SiderealSynodicMonth        from './pages/SiderealSynodicMonth'
import ObliquityExplorer           from './pages/ObliquityExplorer'
import PrecessionExplorer          from './pages/PrecessionExplorer'
import EccentricityExplorer        from './pages/EccentricityExplorer'
import StackedSignal               from './pages/StackedSignal'
import KeplerLaw1                  from './pages/KeplerLaw1'
import KeplerLaw2                  from './pages/KeplerLaw2'
import KeplerLaw3                  from './pages/KeplerLaw3'
import KeplerTriangulation         from './pages/KeplerTriangulation'
import InverseSquareLaw            from './pages/InverseSquareLaw'
import HurricaneSteering           from './pages/HurricaneSteering'
import HurricaneClimatology        from './pages/HurricaneClimatology'
import HurricaneHazards            from './pages/HurricaneHazards'
import TornadoClimatology          from './pages/TornadoClimatology'
import SurfaceMap                     from './pages/SurfaceMap'
import SurfaceAnalysis               from './pages/SurfaceAnalysis'
import SeafloorSpreading               from './pages/SeafloorSpreading'
import PlanetaryRetrograde         from './pages/PlanetaryRetrograde'
import PlanetRotation              from './pages/PlanetRotation'
import MissionToMars               from './pages/MissionToMars'
import PlanetFormation             from './pages/PlanetFormation'
import HrDiagram                   from './pages/HrDiagram'
import StellarLifeCycles           from './pages/StellarLifeCycles'
import TidalRhythm                 from './pages/TidalRhythm'
import TidalLocking                from './pages/TidalLocking'
import SunsPath                    from './pages/SunsPath'
import TurningSky                  from './pages/TurningSky'
import SeaIceExtentExplorer        from './pages/SeaIceExtentExplorer'
import SeaIceHeatmap               from './pages/SeaIceHeatmap'
import SeaIceVolumeExplorer        from './pages/SeaIceVolumeExplorer'
import SeaIceVolumeHeatmap         from './pages/SeaIceVolumeHeatmap'
import JetStream                   from './pages/JetStream'
import AirMasses                   from './pages/AirMasses'
import FrontsCrossSection         from './pages/FrontsCrossSection'
import FrontsMapAnalysis          from './pages/FrontsMapAnalysis'
import SpectralFingerprintLab      from './pages/SpectralFingerprintLab'
import DopplerShiftExplorer        from './pages/DopplerShiftExplorer'
import HubblesLawExplorer          from './pages/HubblesLawExplorer'
import MoonPhaseSimulator          from './pages/MoonPhaseSimulator'
import EclipseExplorer             from './pages/EclipseExplorer'
import TrackingTheMoon             from './pages/TrackingTheMoon'
import FullMoonAltitudes           from './pages/FullMoonAltitudes'
import TemperatureClimatology      from './pages/TemperatureClimatology'
import DewpointClimatology         from './pages/DewpointClimatology'
import TornadoTrackExplorer        from './pages/TornadoTrackExplorer'
import TornadoHistoryNearYou       from './pages/TornadoHistoryNearYou'
import TornadoRecordsTrends        from './pages/TornadoRecordsTrends'
import OutbreakExplorer            from './pages/OutbreakExplorer'
import GlobalTemperatureContext    from './pages/GlobalTemperatureContext'
import GreenhouseGasTracker        from './pages/GreenhouseGasTracker'
import Climographs                 from './pages/Climographs'
import CoreFurnace                 from './pages/CoreFurnace'
import SolarWavelengthsViewer      from './pages/SolarWavelengthsViewer'
import AtmosphereLayers            from './pages/AtmosphereLayers'
import AtmosphericDensity          from './pages/AtmosphericDensity'
import SeaLandBreezes              from './pages/SeaLandBreezes'
import ShakeTable                  from './pages/ShakeTable'
import EarthsEnergyBudget          from './pages/EarthsEnergyBudget'
import CarbonCycle                 from './pages/CarbonCycle'
import ClimateTrends               from './pages/ClimateTrends'
import WaterBudget                 from './pages/WaterBudget'
import ContactMetamorphism         from './pages/ContactMetamorphism'
import DopplerShiftChallenge       from './pages/DopplerShiftChallenge'
import FoucaultPendulum            from './pages/FoucaultPendulum'
import SeasonsExplorer             from './pages/SeasonsExplorer'
import LightPollutionExplorer      from './pages/LightPollutionExplorer'
import AngleOfInsolation           from './pages/AngleOfInsolation'
import SkyColor                    from './pages/SkyColor'
import CloudShades                 from './pages/CloudShades'
import BuildingLongIsland          from './pages/BuildingLongIsland'
import LIGlacialTerrain            from './pages/LIGlacialTerrain'
import BigBangModel                from './pages/BigBangModel'
import OrdersOfMagnitude           from './pages/OrdersOfMagnitude'
import GravityOrbits               from './pages/GravityOrbits'
import SnowSleetFreezingRain       from './pages/SnowSleetFreezingRain'
import RadiationalCooling          from './pages/RadiationalCooling'
import UrbanHeatIsland             from './pages/UrbanHeatIsland'
import MineralPropertiesLab        from './pages/MineralPropertiesLab'
import Contrails                   from './pages/Contrails'
import Vocab                       from './pages/Vocab'

// Email kept out of the markup/bundle as plaintext (base64, decoded only on
// click) so basic scrapers can't harvest it straight from the source.
const CONTACT_EMAIL_B64 = 'am9zaHQzMTEzQHlhaG9vLmNvbQ=='
const X_PROFILE_URL = 'https://x.com/joshtimlin'

function handleContactClick(e) {
  e.preventDefault()
  window.location.href = `mailto:${atob(CONTACT_EMAIL_B64)}`
}

// ── App shell ─────────────────────────────────────────
// BrowserRouter gives every page a plain address (/record-watch). GitHub Pages
// has no server-side routing, so scripts/postbuild.mjs writes one HTML file per
// route after the build; without that file a page would 404 on a direct visit.
// Old /#/route links are sent to the plain address by the script at the top of
// index.html.
// To add a new page:
//   1. Create src/pages/YourPage.jsx
//   2. Import it here
//   3. Add a <Route path="/your-path" element={<YourPage />} />
//   4. Add it to NAV_ITEMS in Header.jsx

export default function App() {
  return (
   <BrowserRouter>
  <ScrollToTop />
  <RouteMeta />
  <Header />
      {/* NOTE: overflowX was previously set inline here (`overflow-x: hidden`)
          to prevent horizontal scrollbars from wide page content. That's been
          moved to `html, body` in the global stylesheet (see src/index.css)
          instead — an overflow value other than 'visible' on a *non-root*
          element like this turns it into a CSS scroll container, which
          silently breaks `position: sticky` for everything inside it
          (this is what broke EarthAndSpace/Home's SectionNav). Setting it on
          html/body avoids that, since the root element's overflow constrains
          the actual viewport scrolling rather than creating a nested one. */}
      <main>
        <Routes>
          <Route path="/"                                    element={<Landing />}                 />
          <Route path="/weatherandclimate"                   element={<WeatherAndClimate />}       />
          <Route path="/isp-live"                            element={<IspLive />}                 />
          <Route path="/current-conditions"                  element={<CurrentConditions />}       />
          <Route path="/cloud-cover-explorer"                element={<CloudCoverExplorer />}      />
          <Route path="/precipsnow"                          element={<PrecipSnow />}              />
          <Route path="/northeast-climate"                   element={<NortheastClimate />}        />
          <Route path="/seasons"                             element={<Seasons />}                 />
          <Route path="/season-map"                          element={<SeasonMap />}               />
          <Route path="/record-watch"                        element={<RecordWatch />}             />
          <Route path="/record-year"                         element={<RecordYear />}              />
          <Route path="/snow-map"                            element={<SnowMap />}                 />
          <Route path="/weather-hours-map"                   element={<WeatherHoursMap />}         />
          <Route path="/sunshine-map"                        element={<SunshineMap />}             />
          <Route path="/long-island-from-space"              element={<LongIslandFromSpace />}     />
          <Route path="/monthly"                             element={<HourlyData />}              />
          <Route path="/annual"                             element={<Climate />}                 />
          <Route path="/enso"                                element={<ENSO />}                    />
          <Route path="/hurricanes"                          element={<Hurricanes />}              />
          <Route path="/tropical-ace"                        element={<TropicalACE />}             />
          <Route path="/fall-foliage"                        element={<FallFoliage />}             />
          <Route path="/tide-watch"                          element={<TideWatch />}               />
          <Route path="/back-trajectories"                   element={<BackTrajectories />}        />
          <Route path="/storm-tracks"                        element={<StormTracks />}             />
          <Route path="/solar"                               element={<Navigate to="/sun-position" replace />} />
          <Route path="/sun-position"                        element={<SunPosition />}             />
          <Route path="/sun-calendar"                        element={<SunCalendar />}             />
          <Route path="/solar-calendar"                      element={<Navigate to="/sun-calendar?tab=calendar&v=noon" replace />} />
          <Route path="/sunrise-sunset-calendar"             element={<Navigate to="/sun-calendar" replace />} />
          <Route path="/sunspot-heatmap"                     element={<SunspotHeatmap />}          />
          <Route path="/solar-cycle-progression"             element={<SolarCycleProgression />}   />
          <Route path="/sunspot-butterfly-diagram"           element={<SunspotButterflyDiagram />} />
          <Route path="/solar-output"                        element={<SolarOutput />}             />
          <Route path="/igneous"                             element={<Igneous />}                 />
          <Route path="/earthandspace"                       element={<EarthAndSpace />}           />
          <Route path="/teachers"                            element={<Teachers />}                />
          <Route path="/links"                               element={<Links />}                   />
          <Route path="/bowens"                              element={<Bowens />}                  />
          <Route path="/metamorphic"                         element={<Metamorphic />}             />
          <Route path="/stream-transport"                    element={<Navigate to="/earthandspace/sediment-transport" replace />} />
          <Route path="/bowens_goldich"                      element={<BowensGoldich />}           />
          <Route path="/ESSRT_8_9_10"                        element={<ESSRT_8_9_10 />}            />
          <Route path="/ESSRT_6_7"                           element={<ESSRT_6_7 />}               />
          <Route path="/ESSRT_14"                            element={<ESSRT_14 />}                />
          <Route path="/ESSRT_15"                            element={<ESSRT_15 />}                />
          <Route path="/ESSRT_16_17"                         element={<ESSRT_16_17 />}             />
          <Route path="/ESSRT_18"                            element={<ESSRT_18 />}                />
          <Route path="/ESSRT_19"                            element={<ESSRT_19 />}                />
          <Route path="/ESSRT_20"                            element={<ESSRT_20 />}                />
          <Route path="/ESSRT_2"                             element={<ESSRT_2 />}                 />
          <Route path="/ESSRT_3"                             element={<ESSRT_3 />}                 />
          <Route path="/ESSRT_5"                             element={<ESSRT_5 />}                 />
          <Route path="/ESSRT_11"                            element={<ESSRT_11 />}                />
          <Route path="/ESSRT_12"                            element={<ESSRT_12 />}                />
          <Route path="/radioactive_decay_simulator"         element={<RadioactiveDecay />}        />
          <Route path="/earthandspace/cloud-formation-lab"   element={<CloudFormationLab />}       />
          <Route path="/earthandspace/seismic-wave-explorer" element={<SeismicWaveExplorer />}     />
          <Route path="/earthandspace/shake-table"           element={<ShakeTable />}              />
          <Route path="/earthandspace/homerun-derby"         element={<HomerunDerby />}            />
          <Route path="/earthandspace/coriolis-effect"       element={<CoriolisEffect />}           />
          <Route path="/dewpoint-frequency"                  element={<DewpointFrequency />}       />
          <Route path="/temp-frequency"                      element={<TempFrequency />}           />
          <Route path="/dewpoint-frequency-monthly"           element={<DewpointFrequencyMonthly />} />
          <Route path="/temp-frequency-monthly"               element={<TempFrequencyMonthly />}    />
          <Route path="/climate-explorer"                    element={<ClimateExplorer />}         />
          <Route path="/wind-hour-heatmap"                   element={<WindHourHeatmap />}         />
          <Route path="/earthandspace/subduction-explorer"   element={<SubductionExplorer />}      />
          <Route path="/earthandspace/flapstronaut"          element={<Flapstronaut />}            />
          <Route path="/dewpoint-threshold-heatmap"          element={<DewpointThresholdHeatmap />} />
          <Route path="/fog-heatmap"                         element={<FogHeatmap />}              />
          <Route path="/thunderstorm-heatmap"                element={<ThunderstormHeatmap />}     />
          <Route path="/winter-precip-heatmap"               element={<WinterPrecipHeatmap />}     />
          <Route path="/snowfall-season-window"              element={<SnowfallSeasonWindow />}    />
          <Route path="/snow-frequency"                      element={<SnowFrequency />}           />
          <Route path="/us-precip-years"                     element={<UsPrecipYears />}           />
          <Route path="/us-snow-seasons"                     element={<UsSnowSeasons />}           />
          <Route path="/winter-precip-types"                 element={<WinterPrecipTypes />}       />
          <Route path="/temperature-climatology"             element={<TemperatureClimatology />}  />
          <Route path="/dewpoint-climatology"                element={<DewpointClimatology />}     />
          <Route path="/temp-threshold-heatmap"              element={<TempThresholdHeatmap />}    />
          <Route path="/streak-tracker"                      element={<StreakTracker />}           />
          <Route path="/slp-heatmap"                         element={<SlpHeatmap />}              />
          <Route path="/wind-threshold-heatmap"              element={<WindThresholdHeatmap />}    />
          <Route path="/temp-heatmap-monthly"                element={<TempHeatmapMonthly />}      />
          <Route path="/temp-heatmap-annual"                 element={<TempHeatmapAnnual />}       />
          <Route path="/precip-heatmap-monthly"              element={<PrecipHeatmapMonthly />}    />
          <Route path="/precip-heatmap-annual"               element={<PrecipHeatmapAnnual />}     />
          <Route path="/enso-heatmap"                        element={<EnsoHeatmap />}             />
          <Route path="/enso-spaghetti"                      element={<EnsoSpaghetti />}           />
          <Route path="/earthandspace/kelvin-wave-explainer" element={<KelvinWaveExplainer />}     />
          <Route path="/pacific-sst-map"                         element={<PacificSstMap />}           />
          <Route path="/global-cloud-cover-trend"               element={<GlobalCloudCoverTrend />}   />
          <Route path="/earthandspace/sidereal-synodic-month" element={<SiderealSynodicMonth />}   />
          <Route path="/earthandspace/obliquity-explorer"     element={<ObliquityExplorer />}       />
          <Route path="/earthandspace/precession-explorer"    element={<PrecessionExplorer />}      />
          <Route path="/earthandspace/eccentricity-explorer"  element={<EccentricityExplorer />}    />
          <Route path="/earthandspace/stacked-signal"         element={<StackedSignal />}           />
          <Route path="/earthandspace/kepler-law1-ellipses"   element={<KeplerLaw1 />}              />
          <Route path="/earthandspace/kepler-law2-areas"      element={<KeplerLaw2 />}              />
          <Route path="/earthandspace/kepler-law3-periods"    element={<KeplerLaw3 />}              />
          <Route path="/earthandspace/kepler-triangulation"   element={<KeplerTriangulation />}     />
          <Route path="/earthandspace/inverse-square-law"     element={<InverseSquareLaw />}        />
          <Route path="/earthandspace/hurricane-steering"     element={<HurricaneSteering />}       />
          <Route path="/earthandspace/hurricane-climatology" element={<HurricaneClimatology />}    />
          <Route path="/earthandspace/hurricane-hazards"     element={<HurricaneHazards />}        />
          <Route path="/earthandspace/tornado-climatology"   element={<TornadoClimatology />}      />
          <Route path="/earthandspace/planetary-retrograde"         element={<PlanetaryRetrograde />}       />
          <Route path="/earthandspace/planet-rotation"              element={<PlanetRotation />}            />
          <Route path="/earthandspace/mission-to-mars"               element={<MissionToMars />}             />
          <Route path="/earthandspace/planet-formation"              element={<PlanetFormation />}           />
          <Route path="/surface-map"                              element={<SurfaceMap />}               />
          <Route path="/surface-analysis"                         element={<SurfaceAnalysis />}          />
          <Route path="/earthandspace/seafloor-spreading"         element={<SeafloorSpreading />}        />
          <Route path="/earthandspace/hr-diagram"                  element={<HrDiagram />}                />
          <Route path="/earthandspace/stellar-life-cycles"         element={<StellarLifeCycles />}        />
          <Route path="/earthandspace/tidal-rhythm"                element={<TidalRhythm />}               />
          <Route path="/earthandspace/tidal-locking"               element={<TidalLocking />}              />
          <Route path="/earthandspace/moon-phase-simulator"        element={<MoonPhaseSimulator />}        />
          <Route path="/earthandspace/eclipse-explorer"            element={<EclipseExplorer />}           />
          <Route path="/earthandspace/tracking-the-moon"           element={<TrackingTheMoon />}           />
          <Route path="/earthandspace/full-moon-altitudes"         element={<FullMoonAltitudes />}         />
          <Route path="/earthandspace/suns-path"                   element={<SunsPath />}                  />
          <Route path="/earthandspace/sun-calendar"                element={<SunCalendar />}               />
          <Route path="/earthandspace/sun-position"                element={<SunPosition />}               />
          <Route path="/earthandspace/turning-sky"                 element={<TurningSky />}                />
          <Route path="/seaice-extent-explorer"                    element={<SeaIceExtentExplorer />}      />
          <Route path="/seaice-heatmap"                            element={<SeaIceHeatmap />}             />
          <Route path="/seaice-volume-explorer"                    element={<SeaIceVolumeExplorer />}      />
          <Route path="/seaice-volume-heatmap"                     element={<SeaIceVolumeHeatmap />}       />
          <Route path="/earthandspace/jet-stream"                  element={<JetStream />}                 />
          <Route path="/earthandspace/air-masses"                  element={<AirMasses />}                 />
          <Route path="/earthandspace/fronts-cross-section"        element={<FrontsCrossSection />}        />
          <Route path="/earthandspace/fronts-map-analysis"         element={<FrontsMapAnalysis />}         />
          <Route path="/earthandspace/snow-sleet-freezing-rain"    element={<SnowSleetFreezingRain />}     />
          <Route path="/earthandspace/spectral-fingerprint-lab"    element={<SpectralFingerprintLab />}    />
          <Route path="/earthandspace/doppler-shift-explorer"      element={<DopplerShiftExplorer />}      />
          <Route path="/earthandspace/hubbles-law-explorer"        element={<HubblesLawExplorer />}        />
          <Route path="/tornado-track-explorer"                    element={<TornadoTrackExplorer />}      />
          <Route path="/tornado-history-near-you"                  element={<TornadoHistoryNearYou />}     />
          <Route path="/us-tornado-climatology"                    element={<TornadoRecordsTrends />}      />
          <Route path="/tornado-outbreak-explorer"                 element={<OutbreakExplorer />}          />
          <Route path="/global-temperature-context"                element={<GlobalTemperatureContext />}  />
          <Route path="/greenhouse-gas-tracker"                     element={<GreenhouseGasTracker />}       />
          <Route path="/climographs"                                element={<Climographs />}                />
          <Route path="/earthandspace/climographs"                 element={<Climographs />}                />
          <Route path="/earthandspace/greenhouse-gas-tracker"      element={<GreenhouseGasTracker />}       />
          <Route path="/earthandspace/core-furnace"                element={<CoreFurnace />}                />
          <Route path="/earthandspace/solar-wavelengths-viewer"    element={<SolarWavelengthsViewer />}     />
          <Route path="/earthandspace/atmosphere-layers"           element={<AtmosphereLayers />}           />
          <Route path="/earthandspace/atmospheric-density"         element={<AtmosphericDensity />}         />
          <Route path="/earthandspace/sea-land-breezes"            element={<SeaLandBreezes />}             />
          <Route path="/earthandspace/earths-energy-budget"        element={<EarthsEnergyBudget />}         />
          <Route path="/earthandspace/carbon-cycle"                element={<CarbonCycle />}                />
          <Route path="/earthandspace/climate-trends"              element={<ClimateTrends />}              />
          <Route path="/earthandspace/water-budget"                element={<WaterBudget />}                />
          <Route path="/earthandspace/station-model-builder"       element={<Navigate to="/ESSRT_18?step=build" replace />} />
          <Route path="/earthandspace/contact-metamorphism"        element={<ContactMetamorphism />}        />
          <Route path="/earthandspace/weathering"                  element={<Weathering />}                 />
          <Route path="/earthandspace/sediment-transport"         element={<SedimentTransport />}        />
          <Route path="/earthandspace/deposition-sorting"         element={<DepositionSorting />}        />
          <Route path="/earthandspace/river-landscapes"           element={<RiverLandscapes />}          />
          <Route path="/earthandspace/sand-dunes"                 element={<SandDunes />}                />
          <Route path="/earthandspace/planetary-wind-belts"        element={<Navigate to="/ESSRT_19?step=rot" replace />} />
          <Route path="/earthandspace/doppler-shift-challenge"     element={<DopplerShiftChallenge />}      />
          <Route path="/earthandspace/big-bang-model"              element={<BigBangModel />}               />
          <Route path="/earthandspace/orders-of-magnitude"         element={<OrdersOfMagnitude />}          />
          <Route path="/earthandspace/foucault-pendulum"           element={<FoucaultPendulum />}           />
          <Route path="/earthandspace/seasons-explorer"            element={<SeasonsExplorer />}            />
          <Route path="/earthandspace/light-pollution-explorer"    element={<LightPollutionExplorer />}     />
          <Route path="/earthandspace/angle-of-insolation"         element={<AngleOfInsolation />}          />
          <Route path="/earthandspace/sky-color"                   element={<SkyColor />}                   />
          <Route path="/earthandspace/radiational-cooling"         element={<RadiationalCooling />}         />
          <Route path="/earthandspace/urban-heat-island"           element={<UrbanHeatIsland />}            />
          <Route path="/earthandspace/cloud-shades"                element={<CloudShades />}                />
          <Route path="/earthandspace/building-long-island"        element={<BuildingLongIsland />}         />
          <Route path="/earthandspace/long-island-glacial-terrain" element={<LIGlacialTerrain />}           />
          <Route path="/earthandspace/gravity-orbits"              element={<GravityOrbits />}              />
          <Route path="/earthandspace/mineral-properties-lab"      element={<MineralPropertiesLab />}       />
          <Route path="/earthandspace/contrails"                   element={<Contrails />}                  />
          <Route path="/earthandspace/vocab"                       element={<Vocab />}                    />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer style={{
        borderTop: '0.5px solid var(--color-border)',
        padding: '1.25rem 2rem',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.75rem 1.5rem',
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '11px',
            color: 'var(--color-text-muted)',
            letterSpacing: '0.05em',
          }}>
            © {new Date().getFullYear()} ContextClimate
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <a
            href="/privacy.html"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              color: 'var(--color-text-muted)',
              letterSpacing: '0.05em',
              textDecoration: 'none',
              transition: 'color 0.15s',
            }}
            onMouseOver={e => e.target.style.color = 'var(--color-text-secondary)'}
            onMouseOut={e => e.target.style.color = 'var(--color-text-muted)'}
          >
            Privacy Policy
          </a>

          <a
            href="#"
            onClick={handleContactClick}
            aria-label="Contact"
            style={{ display: 'flex', color: 'var(--color-text-muted)', transition: 'color 0.15s' }}
            onMouseOver={e => e.currentTarget.style.color = 'var(--accent-live)'}
            onMouseOut={e => e.currentTarget.style.color = 'var(--color-text-muted)'}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="M3 7l9 6 9-6" />
            </svg>
          </a>

          <a
            href={X_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="X (Twitter)"
            style={{ display: 'flex', color: 'var(--color-text-muted)', transition: 'color 0.15s' }}
            onMouseOver={e => e.currentTarget.style.color = 'var(--accent-live)'}
            onMouseOut={e => e.currentTarget.style.color = 'var(--color-text-muted)'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </a>
        </div>
      </footer>
    </BrowserRouter>
  )
}
