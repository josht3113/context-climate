import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function EnsoHeatmap() {
  // pass ?tab=…&i=…&a=…&span=…&sel=… through to the tool
  const search = useLocation().search
  useEffect(() => { document.title = 'ENSO History · Context Climate' }, [])
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}enso-heatmap.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="ENSO History"
      />
    </div>
  )
}
