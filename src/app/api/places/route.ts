import { requireCoach } from '@/lib/server-auth'

export const runtime = 'nodejs'

type Feature = { geometry?: { coordinates?: [number, number] }; properties?: Record<string, string | undefined> }

/** Coaches: place search for event locations. Free OpenStreetMap search (Photon by Komoot), biased to Portland. */
export async function POST(req: Request) {
  const auth = await requireCoach(req)
  if (!auth.ok) return auth.response
  const { q } = (await req.json().catch(() => ({}))) as { q?: string }
  const query = String(q || '').trim().slice(0, 120)
  if (query.length < 3) return Response.json({ places: [] })
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=45.548&lon=-122.632&limit=7&lang=en`
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'GeneralsBaseballApp/1.0 (app.generalsbaseball.org)' }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) return Response.json({ places: [], error: 'Place search is busy. Type the location instead.' })
    const data = (await r.json()) as { features?: Feature[] }
    const seen = new Set<string>()
    const places = (data.features || [])
      .map((f) => {
        const p = f.properties || {}
        const [lon, lat] = f.geometry?.coordinates || [0, 0]
        const street = [p.housenumber, p.street].filter(Boolean).join(' ')
        const name = p.name || street || p.city || ''
        const address = [street && street !== name ? street : null, p.city, p.state ? (p.state === 'Oregon' ? 'OR' : p.state === 'Washington' ? 'WA' : p.state) : null, p.postcode].filter(Boolean).join(', ')
        return { name, address, lat, lon }
      })
      .filter((x) => x.name && !seen.has(`${x.name}|${x.address}`) && seen.add(`${x.name}|${x.address}`))
    return Response.json({ places }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
  } catch {
    return Response.json({ places: [], error: 'Place search is busy. Type the location instead.' })
  }
}
