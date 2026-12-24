import { useLocation } from 'react-router-dom'

export default function FullMoonAltitudes() {
  const { search } = useLocation()   // passes ?lat=…&tab=…&view=… through to the tool
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`/full-moon-altitudes.html${search}`}
        title="Full Moon Altitudes"
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      />
    </div>
  )
}
