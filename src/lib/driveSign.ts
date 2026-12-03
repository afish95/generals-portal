import { createHmac } from 'crypto'

/** Signature that lets /api/drive-video stream a Drive file a coach chose for Compare (server only). */
export function driveSig(id: string): string | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return null
  return createHmac('sha256', key).update(`drive-video:${id}`).digest('base64url').slice(0, 32)
}
