import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function EnsoSpaghetti() {
  // pass ?tab=…&i=…&view=…&hl=… through to the tool
  const search = useLocation().search
  useEffect(() => { document.title = 'ENSO Analog Spaghetti · Context Climate' }, [])
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}enso-analog-spaghetti.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="ENSO Analog Spaghetti"
      />
    </div>
  )
}
