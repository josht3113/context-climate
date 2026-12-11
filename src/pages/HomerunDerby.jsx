export default function HomerunDerby() {
  return (
    <div style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0 }}>
      <iframe
        src="/homerun-derby.html"
        title="Homerun Derby Simulator"
        style={{ width: '100%', height: 'calc(100vh - 56px)', border: 'none', display: 'block' }}
        allow="fullscreen"
      />
    </div>
  )
}
