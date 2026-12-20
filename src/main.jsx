import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { ADS_ENABLED, AD_CLIENT } from './config/ads'

// AdSense loader — injected only when ads are switched on (src/config/ads.js).
if (ADS_ENABLED) {
  const s = document.createElement('script')
  s.async = true
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`
  s.crossOrigin = 'anonymous'
  document.head.appendChild(s)
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
