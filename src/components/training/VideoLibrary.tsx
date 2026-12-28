'use client'

// Training → Tools → Video Library: every drill with a video, split into Arm Care (the Armored Heat and Arm Care folders) and
// Training Drills (everything else), filterable by body area and focus. Areas and focuses come from each
// drill's tags plus keywords in its name and how-to, so new drills sort themselves.
// Pitch Grips: the folders inside the "Pitch Grips" folder, one per pitch. A grip shows with or without a video; one that
// isn't in a pitch's folder yet stays hidden from players.

import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { DrillReveal } from '@/components/library/VideoEmbed'

type Drill = { id: number; name: string; video_url: string | null; notes: string | null; tags: string[] | null; folder_id: number | null }
type Folder = { id: number; name: string; parent_id: number | null; sort_order: number }
type Lib = 'arm' | 'train' | 'grips'
type Item = Drill & { title: string; root: string; areas: string[]; focus: string[]; text: string; order: number; cue: string | null }

const has = (re: RegExp, s: string) => re.test(s)

// ----- Arm Care (Armored Heat) -----
const ARM_AREAS: [string, RegExp][] = [
  ['Rotator Cuff', /\bER\b|\bIR\b|external rotation|90\/90|rotator|infraspinatus|teres|bully|halos|\bY'?s?\b|\bT'?s\b|\bY,|ball drops|alphabet|dribbles|shoulder circles|\bGH\b|horizontal abduction|abduction/i],
  ['Scap & Serratus', /scap|serratus|protraction|bear|wall angels|pike|crawl/i],
  ['Forearm & Elbow', /forearm|pronation|supination|ulnar|radial|fingertip|deviation|wrist|elbow/i],
  ['T-Spine', /t[ -]?spine|thoracic|open books|washers|disassociation/i],
  ['Lats, Pecs & Traps', /\blat\b|\blats\b|\bpec\b|pecs|levator|trap stretch|upper trap/i],
  ['Nerve Glides', /nerve/i],
  ['Core & Hips', /plank|split squat|core|diagonal lift|stability ball (diagonal|rotation)|rotation holds|\bhip/i],
  ['Deceleration', /decel/i],
]
const ARM_FOCUS: [string, RegExp][] = [
  ['Warm-Up', /warm-?up|pre[- ]throw|activation/i],
  ['Strength', /tubing|band|iso|eccentric|weighted ball|ball drops|bully|kettlebell|\bkb\b|\bdb|dumbbell|punch|plyo drops|swings|protraction|pikes|bear|crawl|halos/i],
  ['Stability', /plank|stability|hold|iso|tripod|closed chain/i],
  ['Mobility & Stretch', /stretch|elongation|mobility|mobiliz|open books|rotation|washers|glides|myofascial|release|foam roll|pin and|wall angels|disassociation/i],
  ['Recovery', /recovery|myofascial|release|foam roll|glides/i],
]

// ----- Training Drills (tags first, then name keywords) -----
const TRAIN_AREAS: [string, RegExp][] = [
  ['Shoulder & Arm', /shoulder|rotator|scapula|elbow|forearm|arm care/i],
  ['Core', /core|anti-|brace|chop|rotation|plank/i],
  ['Hips & Glutes', /\bhip|glute|hinge/i],
  ['Legs', /lower body|squat|lunge|split squat|quads|hamstrings|jump|sprint|landing/i],
  ['Upper Body', /upper body|chest|back|push|pull|row/i],
  ['T-Spine', /t-spine|thoracic/i],
  ['Full Body', /full body|crawl|carry|sled/i],
]
const TRAIN_FOCUS: [string, RegExp][] = [
  ['Throwing', /throw|weighted ball|plyocare|long toss|arm strength|velocity|catch play|pulldown|plyo/i],
  ['Pitching', /pitching|bullpen|delivery|mound/i],
  ['Hitting', /hitting|bat speed|swing|tee|exit velo/i],
  ['Catching', /catching|receiving|blocking|framing|pop time/i],
  ['Fielding', /fielding|ground ball|glove/i],
  ['Speed & Agility', /speed|agility|sprint|baserunning|lateral/i],
  ['Strength & Power', /strength|power|plyometric|explosiv|medicine ball|jump|barbell|dumbbell|kettlebell|trap bar|landmine/i],
  ['Mobility', /mobility|flexibility|stretch|foam roller|mobility prep/i],
  ['Arm Care', /arm care|rotator|scapula|j-band|recovery/i],
  ['Warm-Up', /warm-up|warm up|activation/i],
]
const pick = (rules: [string, RegExp][], s: string) => rules.filter(([, re]) => has(re, s)).map(([k]) => k)

export default function VideoLibrary() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [lib, setLib] = useState<Lib>('arm')
  const [area, setArea] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(30)

  useEffect(() => {
    let cancelled = false
    const sb = createClient()
    Promise.all([
      sb.from('library_folders').select('id, name, parent_id, sort_order').eq('kind', 'drill'),
      sb.from('exercises').select('id, name, video_url, notes, tags, folder_id').eq('is_active', true).eq('is_demo', false).or('video_url.not.is.null,notes.not.is.null').order('name'),
    ]).then(([f, e]) => {
      if (cancelled) return
      const folders = new Map(((f.data as Folder[]) || []).map((x) => [x.id, x]))
      const rootOf = (id: number | null) => {
        let cur = id != null ? folders.get(id) : undefined
        while (cur?.parent_id != null && folders.get(cur.parent_id)) cur = folders.get(cur.parent_id)
        return cur?.name || ''
      }
      const all = ((e.data as Drill[]) || []).map((d) => {
        const root = rootOf(d.folder_id)
        const title = d.name.replace(/^20\d\d\s+/, '').trim()
        return { ...d, root, title }
      })
      // Armored Heat: the 2026 set wins over an older copy with the same name
      const arm2026 = new Set(all.filter((d) => /^armored heat 20/i.test(d.root)).map((d) => d.title.toLowerCase()))
      const out: Item[] = []
      for (const d of all) {
        if (/player testing/i.test(d.root)) continue
        if (/^pitch grips$/i.test(d.root)) {
          const pitch = d.folder_id != null ? folders.get(d.folder_id) : undefined
          if (!pitch?.parent_id) continue
          const text = `${d.title} ${pitch.name} ${d.notes || ''}`.toLowerCase()
          out.push({ ...d, areas: [pitch.name], focus: [], text, root: 'grips', order: pitch.sort_order * 2 + (d.notes ? 0 : 1), cue: d.notes?.match(/^Cue:\s*(.+)$/m)?.[1] ?? null })
          continue
        }
        if (!d.video_url) continue
        const isArm = /^(armored heat|arm care)/i.test(d.root)
        if (/^armored heat$/i.test(d.root) && arm2026.has(d.title.toLowerCase())) continue
        const text = `${d.title} ${(d.tags || []).join(' ')} ${isArm ? d.notes || '' : ''} ${d.folder_id != null ? folders.get(d.folder_id)?.name || '' : ''}`
        const areas = pick(isArm ? ARM_AREAS : TRAIN_AREAS, isArm ? `${d.title} ${(d.tags || []).join(' ')}` : text)
        const focusL = pick(isArm ? ARM_FOCUS : TRAIN_FOCUS, text)
        out.push({ ...d, areas, focus: focusL, text: text.toLowerCase(), root: isArm ? 'arm' : 'train', order: 0, cue: null })
      }
      setItems(out.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)))
    })
    return () => {
      cancelled = true
    }
  }, [])

  const inLib = useMemo(() => (items || []).filter((i) => i.root === lib), [items, lib])
  const AREAS = lib === 'grips' ? [...new Set(inLib.map((i) => i.areas[0]))] : (lib === 'arm' ? ARM_AREAS : TRAIN_AREAS).map(([k]) => k).filter((k) => inLib.some((i) => i.areas.includes(k)))
  const FOCUS = lib === 'grips' ? [] : (lib === 'arm' ? ARM_FOCUS : TRAIN_FOCUS).map(([k]) => k).filter((k) => inLib.some((i) => i.focus.includes(k)))
  const shown = inLib.filter((i) => (!area || i.areas.includes(area)) && (!focus || i.focus.includes(focus)) && (!q.trim() || i.text.includes(q.trim().toLowerCase())))

  const switchLib = (l: Lib) => {
    setLib(l)
    setArea(null)
    setFocus(null)
    setLimit(l === 'grips' ? 100 : 30)
  }
  const chip = (on: boolean) => `shrink-0 px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer border ${on ? 'bg-[#1746b8] border-[#1746b8] text-white' : 'bg-white border-slate-200 text-slate-600'}`

  return (
    <section className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-base font-black text-slate-900">Video Library</h2>
        {items && <span className="text-[11px] font-bold text-slate-400">{shown.length} {lib === 'grips' ? 'grip' : 'video'}{shown.length === 1 ? '' : 's'}</span>}
      </div>
      <div className="grid grid-cols-3 gap-1 p-1.5 rounded-2xl bg-slate-100">
        {(
          [
            ['arm', 'Arm Care'],
            ['train', 'Training Drills'],
            ['grips', 'Pitch Grips'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" onClick={() => switchLib(k)} className={`min-h-9 px-1 py-1.5 rounded-xl text-xs leading-tight font-extrabold cursor-pointer ${lib === k ? 'bg-white text-[#1746b8] shadow-sm' : 'text-slate-500'}`}>
            {l}
          </button>
        ))}
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={lib === 'arm' ? 'Search arm care…' : lib === 'grips' ? 'Search grips…' : 'Search drills…'} className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold outline-none focus:border-[#1746b8]" />
      </div>
      {AREAS.length > 0 && (
        <div>
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">{lib === 'grips' ? 'Pitch' : 'Body Area'}</div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            <button type="button" onClick={() => setArea(null)} className={chip(!area)}>All</button>
            {AREAS.map((a) => (
              <button key={a} type="button" onClick={() => setArea(area === a ? null : a)} className={chip(area === a)}>{a}</button>
            ))}
          </div>
        </div>
      )}
      {FOCUS.length > 0 && (
        <div>
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">Focus</div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            <button type="button" onClick={() => setFocus(null)} className={chip(!focus)}>All</button>
            {FOCUS.map((f) => (
              <button key={f} type="button" onClick={() => setFocus(focus === f ? null : f)} className={chip(focus === f)}>{f}</button>
            ))}
          </div>
        </div>
      )}
      {!items ? (
        <p className="text-xs font-semibold text-slate-400 py-6 text-center">Loading videos…</p>
      ) : shown.length === 0 ? (
        <p className="text-xs font-semibold text-slate-400 py-6 text-center">{lib === 'grips' ? 'No grips match. Try another pitch.' : 'No videos match. Try another filter.'}</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {shown.slice(0, limit).map((i, n, list) => (
            <div key={i.id} className="py-2.5">
              {lib === 'grips' && i.areas[0] !== list[n - 1]?.areas[0] && <h3 className="text-[15px] font-black text-[#1746b8] mb-1.5">{i.areas[0]}</h3>}
              <DrillReveal name={i.title} videoUrl={i.video_url} notes={i.notes} meta={lib === 'grips' ? i.cue : [...i.areas.slice(0, 2), ...i.focus.slice(0, 1)].join(' · ') || null} />
            </div>
          ))}
        </div>
      )}
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + 40)} className="w-full py-2.5 rounded-2xl bg-slate-100 text-xs font-extrabold text-slate-700 cursor-pointer">
          Show More ({shown.length - limit})
        </button>
      )}
    </section>
  )
}
