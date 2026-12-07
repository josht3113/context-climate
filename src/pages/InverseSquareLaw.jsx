import { useLocation } from 'react-router-dom'

export default function InverseSquareLaw() {
  // pass the query string through so links can open a tab or view
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}inverse-square-law.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="The Inverse Square Law"
      />
    </div>
  )
}
