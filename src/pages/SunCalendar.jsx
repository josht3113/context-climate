import { useLocation } from 'react-router-dom'

export default function SunCalendar() {
  // pass ?tab=…&p=…&y=… through so links can open a specific view
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}sun-calendar.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="Sun Calendar"
      />
    </div>
  )
}
