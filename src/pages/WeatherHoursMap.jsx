import { useLocation } from 'react-router-dom'

export default function WeatherHoursMap() {
  // pass ?l=…&y=…&v=…&mo=…&hr=…&pk=…&st=… through to the tool
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}weather-hours-map.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="US Weather Hours Map"
      />
    </div>
  )
}
