import { requireCoach } from '@/lib/server-auth'
import { driveSig } from '@/lib/driveSign'

// POST { id } → a playable link for a Google Drive video a coach pasted into Compare.
// The signature lets /api/drive-video stream it (it normally only streams drill and announcement videos).
export async function POST(req: Request) {
  const c = await requireCoach(req)
  if (!c.ok) return c.response
  const { id } = (await req.json().catch(() => ({}))) as { id?: string }
  if (!id || !/^[\w-]{20,80}$/.test(id)) return Response.json({ error: 'That doesn’t look like a Google Drive video link' }, { status: 400 })
  const sig = driveSig(id)
  return Response.json({ src: `/api/drive-video?id=${id}${sig ? `&sig=${sig}` : ''}` })
}
