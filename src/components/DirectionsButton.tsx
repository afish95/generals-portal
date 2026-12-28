'use client'

import { useBackClose } from '@/lib/backNav'
import { useState } from 'react'
import { Navigation, X } from 'lucide-react'
import { directionsUrl, mapLink } from '@/lib/schedule'

type Loc = { location?: string | null; location_url?: string | null }
const KEY = 'generals.mapsApp'

/** "Directions" for an event with an address: asks Apple Maps or Google Maps (last choice listed first). */
export default function DirectionsButton({ e, label = 'Directions', className, compact }: { e: Loc; label?: string; className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  useBackClose(() => setOpen(false), open)
  if (!mapLink(e)) return null
  let last: string | null = null
  try {
    last = localStorage.getItem(KEY)
  } catch {}
  const apps = (last === 'google' ? ['google', 'apple'] : ['apple', 'google']) as ('apple' | 'google')[]
  const place = (e.location || '').trim()
  return (
    <>
      <button
        type="button"
        onClick={(ev) => {
          ev.stopPropagation()
          setOpen(true)
        }}
        className={
          className ||
          `inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1746b8]/10 text-[#1746b8] font-extrabold cursor-pointer ${compact ? 'min-h-8 px-2.5 text-[11px]' : 'min-h-10 px-3.5 text-xs'}`
        }
      >
        <Navigation className="w-3.5 h-3.5" /> {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end lg:items-center justify-center" role="dialog" aria-modal onClick={(ev) => ev.stopPropagation()}>
          <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="gen-dim-in absolute inset-0 bg-slate-900/40 cursor-default" />
          <div className="gen-wipe-up relative w-full max-w-md bg-white rounded-t-3xl lg:rounded-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
            <div className="mx-auto w-10 h-1 rounded-full bg-slate-200 lg:hidden" />
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">Directions</h3>
                {place && <p className="text-xs font-semibold text-slate-500 truncate">{place}</p>}
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="gen-hit w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-50 rounded-2xl border border-slate-200 divide-y divide-slate-200 overflow-hidden">
              {apps.map((app) => {
                const href = directionsUrl(e, app)
                if (!href) return null
                return (
                  <a
                    key={app}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      try {
                        localStorage.setItem(KEY, app)
                      } catch {}
                      setOpen(false)
                    }}
                    className="w-full min-h-12 flex items-center gap-3 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-white"
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-white ${app === 'apple' ? 'bg-slate-900' : 'bg-[#1a73e8]'}`}>
                      <Navigation className="w-4 h-4" />
                    </span>
                    {app === 'apple' ? 'Apple Maps' : 'Google Maps'}
                  </a>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
