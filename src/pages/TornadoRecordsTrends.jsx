import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function TornadoRecordsTrends() {
  // pass ?tab=…&ratings=…&rank=…&year=… through so links can open a set view
  const search = useLocation().search

  useEffect(() => {
    document.title = 'U.S. Tornado Records & Trends — ContextClimate'
  }, [])

  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}us-tornado-climatology.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="U.S. Tornado Records & Trends"
      />
    </div>
  )
}
