'use client'

import { useEffect, useRef, useState } from 'react'
import { History, MapPin, Navigation } from 'lucide-react'
import { inputClass } from '@/components/ui'
import { callApi } from '@/lib/api'

type Place = { name: string; address: string; lat: number; lon: number }
/** Google Maps link that opens the map app on iPhone and Android */
export const mapsUrl = (p: { name: string; address?: string; lat?: number; lon?: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([p.name, p.address].filter(Boolean).join(', ') || `${p.lat},${p.lon}`)}`

/** Location box for events: suggests places you've used before and places on the map as you type; picking one fills the name and the map link. */
export default function LocationField({
  value,
  url,
  onChange,
  recent = [],
}: {
  value: string
  url: string
  onChange: (location: string, url: string) => void
  /** Locations already used on the schedule, with their map links */
  recent?: { location: string; url: string | null }[]
}) {
  const [open, setOpen] = useState(false)
  const [places, setPlaces] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const typed = useRef(false)

  useEffect(() => {
    if (!typed.current) return
    const q = value.trim()
    if (timer.current) clearTimeout(timer.current)
    if (q.length < 3) return setPlaces([])
    timer.current = setTimeout(async () => {
      setBusy(true)
      const res = await callApi<{ places: Place[]; error?: string }>('/api/places', { body: { q } })
      setBusy(false)
      if (res.ok) {
        setPlaces(res.data.places || [])
        setNote(res.data.error || null)
      }
    }, 350)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [value])

  const q = value.trim().toLowerCase()
  const used = recent.filter((r) => r.location && (!q || r.location.toLowerCase().includes(q)) && r.location.toLowerCase() !== q).slice(0, 4)
  const show = open && (used.length > 0 || places.length > 0 || busy)
  const pick = (location: string, link: string) => {
    typed.current = false
    onChange(location, link)
    setOpen(false)
    setPlaces([])
  }

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={value}
          onChange={(e) => {
            typed.current = true
            onChange(e.target.value, url)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 200)}
          placeholder="Search a place or type a location"
          autoComplete="off"
          className={`${inputClass} pl-9`}
          aria-label="Location"
        />
        {show && (
          <div className="absolute z-30 left-0 right-0 mt-1 rounded-2xl border border-slate-200 bg-white shadow-lg overflow-hidden max-h-80 overflow-y-auto">
            {used.map((r) => (
              <button key={`u${r.location}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r.location, r.url || '')} className="w-full min-h-11 px-3 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 cursor-pointer">
                <History className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="min-w-0 text-sm font-bold text-slate-800 truncate">{r.location}</span>
              </button>
            ))}
            {places.map((p) => {
              const label = p.address ? `${p.name} · ${p.address}` : p.name
              return (
                <button key={`p${p.lat},${p.lon},${p.name}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(label, mapsUrl(p))} className="w-full min-h-11 px-3 py-2 text-left flex items-center gap-2.5 hover:bg-slate-50 cursor-pointer">
                  <MapPin className="w-4 h-4 text-[#1746b8] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-800 truncate">{p.name}</span>
                    {p.address && <span className="block text-[11px] font-semibold text-slate-400 truncate">{p.address}</span>}
                  </span>
                </button>
              )
            })}
            {busy && <div className="px-3 py-2 text-[11px] font-semibold text-slate-400">Searching the map…</div>}
            {places.length > 0 && <div className="px-3 py-1 text-[9px] font-semibold text-slate-300 text-right">Map data © OpenStreetMap</div>}
          </div>
        )}
      </div>
      {note && <p className="text-[11px] font-semibold text-amber-700">{note}</p>}
      <div className="flex items-center gap-2">
        <input value={url} onChange={(e) => onChange(value, e.target.value)} inputMode="url" autoCapitalize="none" placeholder="Map link (filled in when you pick a place)" className={`${inputClass} flex-1 min-w-0`} aria-label="Map link" />
        {(url || value.trim()) && (
          <a href={/^https?:\/\//.test(url) ? url : mapsUrl({ name: value.trim() })} target="_blank" rel="noreferrer" className="shrink-0 min-h-11 px-3 rounded-xl bg-slate-100 text-[#1746b8] text-xs font-extrabold flex items-center gap-1">
            <Navigation className="w-3.5 h-3.5" /> Map
          </a>
        )}
      </div>
    </div>
  )
}
