import { useLocation } from 'react-router-dom'

export default function SunspotButterflyDiagram() {
  // pass ?cycle=… through so links can open one cycle
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}sunspot-butterfly-diagram.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="Sunspot Butterfly Diagram"
      />
    </div>
  )
}
