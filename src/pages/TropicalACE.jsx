import { useLocation } from 'react-router-dom'

export default function TropicalACE() {
  // pass ?b=…&v=…&y=… through so links can open a basin, view and season
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}tropical-ace.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="Tropical ACE Tracker"
      />
    </div>
  )
}
