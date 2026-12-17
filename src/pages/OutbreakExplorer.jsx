import { useLocation } from 'react-router-dom'

export default function OutbreakExplorer() {
  // pass ?o=…/?d=… through so links can open one outbreak or day
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}tornado-outbreak-explorer.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="Tornado Outbreak Explorer"
      />
    </div>
  )
}
