export default function SolarWavelengthsViewer() {
  return (
    <div style={{ position: 'fixed', top: 56, left: 0, right: 0, bottom: 0 }}>
      <iframe
        src="/solar-wavelengths-viewer.html"
        title="Solar Wavelengths Viewer"
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}
