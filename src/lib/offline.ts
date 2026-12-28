// ---------------------------------------------------------------------------
// Offline mode for the database connection.
//
// Every Supabase data request goes through offlineFetch:
//   • Reads (GET, and read-only RPCs) are saved on the device. With no
//     connection, the last saved copy is returned, so screens show the data
//     they last loaded.
//   • Everyday logging (Day Plan check-offs, check-ins, body weight, set logs,
//     Log a Stat, bullpens, attendance, staff Present/Absent) is queued on the
//     device when offline and uploaded automatically once back online. Queued
//     items carry keys or natural unique keys, so sending one twice never
//     double-logs.
//   • Pending changes are layered onto read results, so a check-off made
//     offline still shows as checked after the screen reloads.
//   • Anything else that writes (Coach Office building, messages,
//     notifications) answers "You're offline. This needs internet."
// ---------------------------------------------------------------------------
import { READ_RPCS } from './readRpcs'
import { GUEST_ID } from './guest'
import { notifySaved } from './feedback'

type QItem = {
  id?: number
  user: string
  ts: number
  method: string
  url: string
  headers: Record<string, string>
  body: string | null
  table: string
  rpc?: string
  fakeIds?: number[]
}
type Cached = { k: string; ts: number; status: number; headers: Record<string, string>; body: string }
export type OfflineState = { online: boolean; pending: number; failed: number; syncing: boolean; justSynced: boolean; slow?: boolean }

/** Tables whose writes may be queued offline (all have natural unique keys or are safe to replay). */
const QUEUE_TABLES = new Set(['plan_checks', 'habit_logs', 'daily_checkins', 'body_weights', 'set_logs', 'attendance', 'class_attendance', 'coach_rsvps', 'dismissals', 'workout_swaps', 'combine_results'])
/** Write RPCs that may be queued (each takes a p_key so a replay is saved once). */
const QUEUE_RPCS = new Set(['log_stat', 'save_bullpen', 'save_nine_pocket', 'save_match'])
const KEEP_HEADERS = ['content-type', 'prefer', 'accept', 'apikey', 'x-client-info', 'content-profile', 'accept-profile']
const CACHE_DAYS = 30
const LAST_USER = 'generals.lastUser'
export const OFFLINE_EVENT = 'generals-offline'
const OFFLINE_MSG = "You're offline. This needs internet."

const isBrowser = () => typeof window !== 'undefined' && typeof indexedDB !== 'undefined'
const rawFetch = (input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init)

// ----- tiny IndexedDB helper -----
let dbp: Promise<IDBDatabase | null> | null = null
function db(): Promise<IDBDatabase | null> {
  if (!isBrowser()) return Promise.resolve(null)
  if (!dbp)
    dbp = new Promise((resolve) => {
      try {
        const r = indexedDB.open('generals-offline', 1)
        r.onupgradeneeded = () => {
          const d = r.result
          if (!d.objectStoreNames.contains('cache')) d.createObjectStore('cache', { keyPath: 'k' })
          if (!d.objectStoreNames.contains('queue')) d.createObjectStore('queue', { keyPath: 'id', autoIncrement: true })
          if (!d.objectStoreNames.contains('failed')) d.createObjectStore('failed', { keyPath: 'id', autoIncrement: true })
        }
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  return dbp
}
async function idb<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T | null> {
  const d = await db()
  if (!d) return null
  return new Promise((resolve) => {
    try {
      const t = d.transaction(store, mode)
      const req = fn(t.objectStore(store))
      t.oncomplete = () => resolve(req ? (req.result as T) : null)
      t.onerror = () => resolve(null)
      t.onabort = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

// ----- state -----
let queue: QItem[] = []
let failedCount = 0
let loaded: Promise<void> | null = null
let netDown = false
// A request that timed out means a busy server, not a dead connection: say "slow", keep trying live
let netSlow = false
const isTimeout = (e: unknown) => e instanceof Error && e.message === 'timeout'
function setSlow(v: boolean) {
  if (netSlow !== v) {
    netSlow = v
    emit()
  }
}
let syncing = false
let justSynced = false
let fakeSeq = 0
let sessionGetter: (() => Promise<{ token: string; user: string } | null>) | null = null

export function setSessionGetter(fn: () => Promise<{ token: string; user: string } | null>) {
  sessionGetter = fn
}

function ensureLoaded() {
  if (!loaded)
    loaded = (async () => {
      const items = (await idb<QItem[]>('queue', 'readonly', (s) => s.getAll())) || []
      queue = items.sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
      failedCount = (await idb<number>('failed', 'readonly', (s) => s.count())) || 0
      // Drop old cached reads
      const cutoff = Date.now() - CACHE_DAYS * 864e5
      const all = (await idb<Cached[]>('cache', 'readonly', (s) => s.getAll())) || []
      const old = all.filter((c) => c.ts < cutoff).map((c) => c.k)
      if (old.length) await idb('cache', 'readwrite', (s) => void old.forEach((k) => s.delete(k)))
      emit()
      if (isBrowser()) {
        window.addEventListener('online', () => {
          netDown = false
          emit()
          flush()
        })
        window.addEventListener('offline', emit)
        document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && flush())
        setInterval(() => queue.length && flush(), 20000)
        flush()
      }
    })()
  return loaded
}

export const isOnline = () => !isBrowser() || (navigator.onLine && !netDown)
export function lastUser(): string | null {
  try {
    return localStorage.getItem(LAST_USER)
  } catch {
    return null
  }
}
function currentUserId(): string | null {
  return lastUser()
}
export function offlineState(): OfflineState {
  const me = currentUserId()
  return { online: isOnline(), pending: queue.filter((q) => q.user === me).length, failed: failedCount, syncing, justSynced, slow: netSlow }
}
function emit() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OFFLINE_EVENT, { detail: offlineState() }))
}
function setNet(down: boolean) {
  if (netDown !== down) {
    netDown = down
    emit()
    if (!down) flush()
  }
}

// ----- helpers -----
function userFromAuth(h: Headers): string | null {
  const a = h.get('authorization') || ''
  const tok = a.replace(/^Bearer\s+/i, '')
  const parts = tok.split('.')
  if (parts.length !== 3) return null
  try {
    const json = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    const sub = typeof json.sub === 'string' ? json.sub : null
    if (sub) {
      try {
        localStorage.setItem(LAST_USER, sub)
      } catch {}
    }
    return sub
  } catch {
    return null
  }
}
function headersObj(h: Headers): Record<string, string> {
  const o: Record<string, string> = {}
  KEEP_HEADERS.forEach((k) => {
    const v = h.get(k)
    if (v != null) o[k] = v
  })
  return o
}
function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'x-generals-offline': '1', ...extra } })
}
const offlineError = () => json({ message: OFFLINE_MSG, code: 'OFFLINE', details: '', hint: '' }, 503)
function withTimeout(p: Promise<Response>, ms: number): Promise<Response> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new TypeError('timeout')), ms)
    p.then(
      (r) => {
        clearTimeout(t)
        resolve(r)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      }
    )
  })
}
const nextFakeId = () => -(Math.floor(Date.now() % 1e9) * 100 + (fakeSeq++ % 100))

// ----- PostgREST filter matching (for layering pending changes onto reads) -----
type Filter = { col: string; not: boolean; op: string; val: string }
const SKIP_PARAMS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'])
function parseFilters(sp: URLSearchParams): Filter[] | null {
  const out: Filter[] = []
  for (const [k, v] of sp) {
    if (SKIP_PARAMS.has(k)) continue
    if (k === 'or' || k === 'and' || k.includes('.')) return null
    const m = v.match(/^(not\.)?(eq|neq|gt|gte|lt|lte|in|is)\.([\s\S]*)$/)
    if (!m) return null
    out.push({ col: k, not: !!m[1], op: m[2], val: m[3] })
  }
  return out
}
const inList = (v: string) =>
  v
    .replace(/^\(|\)$/g, '')
    .split(',')
    .map((s) => s.trim().replace(/^"|"$/g, ''))
function test(f: Filter, v: unknown): boolean {
  const s = v == null ? null : String(v)
  let r: boolean
  switch (f.op) {
    case 'eq':
      r = s === f.val
      break
    case 'neq':
      r = s !== f.val
      break
    case 'in':
      r = s != null && inList(f.val).includes(s)
      break
    case 'is':
      r = f.val === 'null' ? v == null : s === f.val
      break
    default: {
      if (s == null) return false
      const a = Number(s),
        b = Number(f.val)
      const num = Number.isFinite(a) && Number.isFinite(b) && s.trim() !== '' && f.val.trim() !== ''
      const cmp = num ? a - b : s < f.val ? -1 : s > f.val ? 1 : 0
      r = f.op === 'gt' ? cmp > 0 : f.op === 'gte' ? cmp >= 0 : f.op === 'lt' ? cmp < 0 : cmp <= 0
    }
  }
  return f.not ? !r : r
}
/** Does a row match these filters? Columns missing from the row use the read's own eq filters; unknown → no match. */
function matches(row: Record<string, unknown>, filters: Filter[], ctx: Map<string, string>) {
  return filters.every((f) => {
    if (f.col in row) return test(f, row[f.col])
    if (ctx.has(f.col)) return test(f, ctx.get(f.col))
    return false
  })
}
const sameVal = (a: unknown, b: unknown) => (a == null ? b == null : b != null && String(a) === String(b))

function overlay(table: string, url: URL, data: unknown): unknown {
  const me = currentUserId()
  const items = queue.filter((q) => q.table === table && !q.rpc && q.user === me)
  if (!items.length) return data
  const getFilters = parseFilters(url.searchParams)
  if (!getFilters) return data
  const ctx = new Map<string, string>()
  getFilters.forEach((f) => !f.not && f.op === 'eq' && ctx.set(f.col, f.val))
  const single = !Array.isArray(data)
  if (single && data == null) return data
  let rows: Record<string, unknown>[] = (single ? [data] : (data as Record<string, unknown>[])).map((r) => ({ ...r }))
  const embeds = (url.searchParams.get('select') || '').includes('(')
  for (const it of items) {
    const u = new URL(it.url)
    const body = it.body ? safeParse(it.body) : null
    if (it.method === 'POST') {
      const list = (Array.isArray(body) ? body : body ? [body] : []) as Record<string, unknown>[]
      const prefer = (it.headers['prefer'] || '').toLowerCase()
      const conflict = (u.searchParams.get('on_conflict') || '').split(',').filter(Boolean)
      const ignore = prefer.includes('ignore-duplicates')
      list.forEach((nr, i) => {
        // upsert: match on the conflict columns; plain insert: an identical row already there means nothing to add
        const keyCols = conflict.length ? conflict : Object.keys(nr).filter((k) => k !== 'id')
        const idx = keyCols.length
          ? rows.findIndex((r) => keyCols.every((c) => sameVal(c in r ? r[c] : ctx.get(c), nr[c])))
          : -1
        if (idx >= 0) {
          if (!ignore) rows[idx] = { ...rows[idx], ...nr }
        } else if (!embeds && matches(nr, getFilters, new Map())) {
          rows.push({ id: it.fakeIds?.[i] ?? nextFakeId(), ...nr })
        }
      })
    } else if (it.method === 'PATCH') {
      const f = parseFilters(u.searchParams)
      if (f && body && typeof body === 'object') rows = rows.map((r) => (matches(r, f, ctx) ? { ...r, ...(body as object) } : r))
    } else if (it.method === 'DELETE') {
      const f = parseFilters(u.searchParams)
      if (f) rows = rows.filter((r) => !matches(r, f, ctx))
    }
  }
  if (table === 'daily_checkins')
    rows = rows.map((r) => {
      const [q, so, a, st] = [r.sleep_quality, r.soreness, r.arm_soreness, r.stress].map((v) => (v == null ? null : Number(v)))
      if (!('readiness' in r) || q == null || so == null || st == null) return r
      const readiness = a == null ? Math.round(((q - 1) / 4) * 40 + ((5 - so) / 4) * 35 + ((5 - st) / 4) * 25) : Math.round(((q - 1) / 4) * 30 + ((5 - so) / 4) * 25 + ((5 - a) / 4) * 25 + ((5 - st) / 4) * 20)
      return { ...r, readiness }
    })
  return single ? rows[0] ?? data : rows
}
function safeParse(s: string): unknown {
  try {
    return JSON.parse(s)
  } catch {
    return null
  }
}

// ----- the fetch used by the Supabase client -----
let saving = 0
/** A save or upload is on its way right now */
export const isSaving = () => saving > 0
export async function offlineFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const m = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
  if (m === 'GET' || m === 'HEAD') return sendOrSave(input, init)
  saving++
  try {
    return await sendOrSave(input, init)
  } finally {
    saving--
  }
}

async function sendOrSave(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isBrowser()) return rawFetch(input, init)
  const req = new Request(input, init)
  const url = new URL(req.url)
  if (!url.pathname.startsWith('/rest/v1/')) {
    // Sign-in token renewals are never cut off: Supabase uses up the old refresh token as soon as it starts,
    // so giving up early (then retrying with the old token) gets the person signed out. Slow is fine; dropped is not.
    if (url.pathname.startsWith('/auth/v1/token')) {
      try {
        const r = await rawFetch(req)
        setNet(false)
        setSlow(false)
        return r
      } catch (e) {
        setNet(true)
        throw e
      }
    }
    // Other auth, storage, functions: straight through
    try {
      // Spotty campus Wi-Fi can hang a request: give up after 12s so the app falls back to saved data
      const r = await withTimeout(rawFetch(req), 15000)
      setNet(false)
      setSlow(false)
      return r
    } catch (e) {
      if (isTimeout(e)) setSlow(true)
      else setNet(true)
      throw e
    }
  }
  await ensureLoaded()
  const method = req.method.toUpperCase()
  const path = url.pathname.slice('/rest/v1/'.length)
  const rpc = path.startsWith('rpc/') ? path.slice(4) : undefined
  const table = rpc ? 'rpc' : path
  const body = method === 'GET' || method === 'HEAD' ? null : await req.clone().text()
  const user = userFromAuth(req.headers) || lastUser() || 'anon'
  const isRead = method === 'GET' || method === 'HEAD' || (rpc != null && READ_RPCS.has(rpc))
  // a guest's work is never sent, kept or queued
  if (!isRead && (body?.includes(GUEST_ID) || url.search.includes(GUEST_ID))) return json(null)
  return isRead ? read(req, url, method, table, body, user) : write(req, url, method, table, rpc, body, user)
}

// ----- short memory cache + in-flight sharing for reads (smooth under load) -----
// When many phones open the app at once, the same screen data was asked for over and over (remounts, several cards
// asking for the same table). Identical reads now share one request, and answers are reused briefly:
// 5 minutes for reference data that rarely changes, 20 seconds for everything else. Any write clears that table
// (and every RPC result, since points/leaderboards read many tables). Chat and notifications are never held.
type Mem = { text: string; status: number; headers: Record<string, string>; at: number }
const mem = new Map<string, Mem>()
const inflight = new Map<string, Promise<Mem | Response>>()
const LONG_TTL = new Set(['team_groups', 'school_days_off', 'bullpen_scripts', 'notify_settings', 'app_text', 'drills_of_week', 'exercises', 'thoughts_of_week', 'opponents', 'library_folders', 'progressions', 'progression_items', 'workout_templates', 'workout_template_items', 'programs', 'program_days', 'practice_templates', 'college_pitch_benchmarks'])
const NO_HOLD = new Set(['messages', 'message_reads', 'message_reactions', 'conversations', 'conversation_members', 'notifications', 'announcements', 'dismissals'])
const NO_HOLD_RPC = new Set(['my_unread_count', 'my_badges', 'my_notifications', 'my_conversations', 'conversations_for', 'conversation_reads', 'unread_counts'])
const ttlOf = (table: string, url: URL) => {
  if (table === 'rpc') return NO_HOLD_RPC.has(url.pathname.split('/').pop() || '') ? 0 : 20_000
  if (NO_HOLD.has(table)) return 0
  return LONG_TTL.has(table) ? 300_000 : 20_000
}
/** Forget held reads: one table (and all RPC results), or everything. */
export function clearReadCache(table?: string) {
  if (!table) return mem.clear()
  for (const k of [...mem.keys()]) if (k.includes(`|/rest/v1/${table}`) || k.includes('|/rest/v1/rpc/')) mem.delete(k)
}

async function read(req: Request, url: URL, method: string, table: string, body: string | null, user: string): Promise<Response> {
  const k = [user, method, url.pathname + url.search, body || '', req.headers.get('accept') || '', req.headers.get('prefer') || ''].join('|')
  // not while this person has changes waiting to upload to this table (those are layered onto each fresh read)
  const me = currentUserId()
  const pendingHere = table !== 'rpc' && queue.some((q) => q.table === table && q.user === me)
  const ttl = navigator.onLine && !pendingHere ? ttlOf(table, url) : 0
  if (ttl) {
    const hit = mem.get(k)
    if (hit && Date.now() - hit.at < ttl) return respondMem(hit)
    const running = inflight.get(k)
    if (running) {
      const r = await running
      return r instanceof Response ? r.clone() : respondMem(r)
    }
    const p = readNet(req, url, method, table, body, user, k).then(async (res) => {
      if (!res.ok || res.headers.get('x-generals-offline')) return res
      const text = method === 'HEAD' ? '' : await res.clone().text()
      const headers: Record<string, string> = {}
      res.headers.forEach((v, h) => (headers[h] = v))
      const m: Mem = { text, status: res.status, headers, at: Date.now() }
      mem.set(k, m)
      return m
    })
    inflight.set(k, p)
    try {
      const r = await p
      return r instanceof Response ? r.clone() : respondMem(r)
    } finally {
      inflight.delete(k)
    }
  }
  return readNet(req, url, method, table, body, user, k)

  function respondMem(m: Mem) {
    return new Response(method === 'HEAD' ? null : m.text, { status: m.status, headers: m.headers })
  }
}

async function readNet(req: Request, url: URL, method: string, table: string, body: string | null, user: string, k: string): Promise<Response> {
  const fromCache = async () => {
    const c = await idb<Cached>('cache', 'readonly', (s) => s.get(k))
    if (!c) return null
    return respond(c.body, c.status, c.headers, true)
  }
  const respond = (text: string, status: number, headers: Record<string, string>, cached: boolean) => {
    let out = text
    const me = currentUserId()
    if (table !== 'rpc' && method === 'GET' && text && queue.some((q) => q.table === table && q.user === me)) {
      const data = safeParse(text)
      if (data != null) out = JSON.stringify(overlay(table, url, data))
    }
    return new Response(method === 'HEAD' ? null : out, { status, headers: { ...headers, ...(cached ? { 'x-generals-offline': '1' } : {}) } })
  }
  if (!navigator.onLine) return (await fromCache()) ?? offlineError()
  let res: Response
  try {
    res = await withTimeout(rawFetch(req.clone()), 12000)
    setNet(false)
    setSlow(false)
  } catch (e) {
    if (isTimeout(e)) setSlow(true)
    else setNet(true)
    return (await fromCache()) ?? offlineError()
  }
  if (!res.ok) return res
  const text = method === 'HEAD' ? '' : await res.text()
  const headers: Record<string, string> = {}
  ;['content-type', 'content-range', 'preference-applied'].forEach((h) => {
    const v = res.headers.get(h)
    if (v) headers[h] = v
  })
  if (text.length < 3_000_000) idb('cache', 'readwrite', (s) => s.put({ k, ts: Date.now(), status: res.status, headers, body: text } satisfies Cached))
  return respond(text, res.status, headers, false)
}

async function write(req: Request, url: URL, method: string, table: string, rpc: string | undefined, body: string | null, user: string): Promise<Response> {
  const r = await writeRaw(req, url, method, table, rpc, body, user)
  // Held reads of this table (and every RPC result) are dropped so the next read sees the change
  clearReadCache(rpc ? undefined : table)
  // Pulse to confirm success (src/lib/feedback.ts): only for writes that went through or were safely queued
  if (r.status < 300) notifySaved(rpc || table)
  return r
}

async function writeRaw(req: Request, url: URL, method: string, table: string, rpc: string | undefined, body: string | null, user: string): Promise<Response> {
  const queueable = rpc ? QUEUE_RPCS.has(rpc) : QUEUE_TABLES.has(table)
  // Changes to something still waiting to upload are applied on the device
  const local = queueable && !rpc ? editPending(url, method, body, user) : null
  if (local) return local
  const mine = queue.some((q) => q.user === user)
  if (queueable && (!isOnline() || mine)) return enqueue(req, url, method, table, rpc, body, user)
  if (!navigator.onLine) return offlineError()
  try {
    const r = await withTimeout(rawFetch(req.clone()), queueable ? 15000 : 30000)
    setNet(false)
    setSlow(false)
    return r
  } catch (e) {
    // Busy server: keep the log safe on the phone (it uploads by itself) without flipping the whole app to offline
    if (isTimeout(e)) setSlow(true)
    else setNet(true)
    return queueable ? enqueue(req, url, method, table, rpc, body, user) : offlineError()
  }
}

/** A delete or edit aimed at a row that only exists in the queue (fake negative id) is applied to the queue itself. */
function editPending(url: URL, method: string, body: string | null, user: string): Response | null {
  if (method !== 'DELETE' && method !== 'PATCH') return null
  const idf = url.searchParams.get('id')
  const m = idf?.match(/^eq\.(-\d+)$/)
  if (!m) return null
  const fake = Number(m[1])
  const it = queue.find((q) => q.user === user && q.fakeIds?.includes(fake))
  if (!it) return method === 'DELETE' ? new Response(null, { status: 204 }) : json([], 200)
  const rows = safeParse(it.body || '')
  const list = (Array.isArray(rows) ? rows : [rows]) as Record<string, unknown>[]
  const i = it.fakeIds!.indexOf(fake)
  if (method === 'DELETE') {
    list.splice(i, 1)
    it.fakeIds!.splice(i, 1)
  } else {
    list[i] = { ...list[i], ...((safeParse(body || '') as object) || {}) }
  }
  if (!list.length) {
    queue = queue.filter((q) => q !== it)
    idb('queue', 'readwrite', (s) => s.delete(it.id!))
  } else {
    it.body = JSON.stringify(Array.isArray(rows) ? list : list[0])
    idb('queue', 'readwrite', (s) => s.put(it))
  }
  emit()
  return method === 'DELETE' ? new Response(null, { status: 204 }) : json([{ id: fake, ...list[i] }], 200)
}

async function enqueue(req: Request, url: URL, method: string, table: string, rpc: string | undefined, body: string | null, user: string): Promise<Response> {
  const parsed = body ? safeParse(body) : null
  const rows = (Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : []) as Record<string, unknown>[]
  const fakeIds = !rpc && method === 'POST' ? rows.map(() => nextFakeId()) : undefined
  const it: QItem = { user, ts: Date.now(), method, url: url.href, headers: headersObj(req.headers), body, table, rpc, fakeIds }
  const id = await idb<number>('queue', 'readwrite', (s) => s.add(it))
  if (id == null) return offlineError() // no device storage (e.g. private browsing)
  it.id = id
  queue.push(it)
  emit()
  setTimeout(flush, 50)
  // Answer like the server would
  if (rpc) return json(null, 200)
  const prefer = (req.headers.get('prefer') || '').toLowerCase()
  if (method === 'DELETE') return new Response(null, { status: 204 })
  if (prefer.includes('return=representation')) {
    const out = method === 'POST' ? rows.map((r, i) => ({ id: fakeIds?.[i], ...r })) : rows
    const single = (req.headers.get('accept') || '').includes('vnd.pgrst.object')
    return json(single ? out[0] ?? null : out, method === 'POST' ? 201 : 200)
  }
  return new Response(null, { status: method === 'POST' ? 201 : 204 })
}

// ----- upload what's waiting -----
export async function flush() {
  if (!isBrowser() || syncing || !navigator.onLine || !sessionGetter) return
  await ensureLoaded()
  if (!queue.length) return
  const s = await sessionGetter().catch(() => null)
  if (!s) return
  const mine = queue.filter((q) => q.user === s.user)
  if (!mine.length) return
  syncing = true
  emit()
  let sent = 0
  try {
    for (const it of mine) {
      let res: Response
      try {
        res = await withTimeout(rawFetch(it.url, { method: it.method, headers: { ...it.headers, Authorization: `Bearer ${s.token}` }, body: it.body }), 20000)
      } catch (e) {
        if (isTimeout(e)) netSlow = true
        else netDown = true
        break
      }
      netDown = false
      netSlow = false
      if (res.status === 401 || res.status >= 500) break
      if (!res.ok && res.status !== 409) {
        // Rejected (e.g. a Log a Stat date now older than a week): keep a copy, stop retrying
        const detail = await res.text().catch(() => '')
        const { id: _drop, ...rest } = it
        void _drop
        await idb('failed', 'readwrite', (st) => st.add({ ...rest, status: res.status, detail }))
        failedCount++
      }
      await idb('queue', 'readwrite', (st) => st.delete(it.id!))
      queue = queue.filter((q) => q !== it)
      sent++
    }
  } finally {
    syncing = false
    if (sent && !queue.some((q) => q.user === s.user)) {
      justSynced = true
      setTimeout(() => {
        justSynced = false
        emit()
      }, 3000)
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('generals-synced'))
    }
    emit()
  }
}

/** Queued RPC calls for this user (e.g. Log a Stat entries waiting to upload). */
export function pendingRpc(name: string): Record<string, unknown>[] {
  const me = currentUserId()
  return queue.filter((q) => q.rpc === name && q.user === me).map((q) => (safeParse(q.body || '') as Record<string, unknown>) || {})
}

export async function clearFailed() {
  await idb('failed', 'readwrite', (s) => s.clear())
  failedCount = 0
  emit()
}

/** Sign-out: how many changes would be left behind, then wipe this device's saved data. */
export function pendingForMe() {
  const me = currentUserId()
  return queue.filter((q) => q.user === me).length
}
export async function clearOfflineData() {
  await idb('cache', 'readwrite', (s) => s.clear())
  try {
    localStorage.removeItem(LAST_USER)
  } catch {}
  emit()
}

export function startOffline() {
  if (isBrowser()) ensureLoaded()
}

/** A new random key for an offline-safe write. */
export const clientKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
