import { useLocation } from 'react-router-dom'

// Solar Output: the Sun's energy and what happens to it on the way to the ground.
// Full-window frame; passes ?tab=…&p=… through so links can open a specific view.
export default function SolarOutput() {
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`${import.meta.env.BASE_URL}solar-output.html${search}`}
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
        title="Solar Output"
      />
    </div>
  )
}
