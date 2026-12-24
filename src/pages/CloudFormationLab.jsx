import { useLocation } from 'react-router-dom'

export default function CloudFormationLab() {
  // pass ?lesson=1, ?tab=… and other settings through to the tool
  const search = useLocation().search
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src={`/cloud_formation_lab.html${search}`}
        title="Cloud Formation Lab"
        style={{ width: '100%', height: 'calc(100vh - 56px)', border: 'none', display: 'block' }}
      />
    </div>
  )
}
