import { useLocation } from 'react-router-dom'

export default function ClimateTrends() {
  // pass ?tab=… and other settings through to the tool
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0, zIndex: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}climate-trends.html${search}`}
        title="Climate Trends Lab"
        style={{ border: 'none', display: 'block', width: '100%', height: '100%' }}
      />
    </div>
  )
}
