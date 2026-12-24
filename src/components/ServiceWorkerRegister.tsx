'use client'

import { useEffect } from 'react'

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
    // iPhones and iPads zoom the whole page in when a small text box is tapped, and it stays zoomed. This stops only that:
    // Apple still lets people pinch to zoom. (Not set on Android, where it would block pinching.)
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    if (apple && meta && !meta.content.includes('maximum-scale')) meta.content += ', maximum-scale=1'
  }, [])
  return null
}
