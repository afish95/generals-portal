'use client'

/** Shown when a load fails or hangs (guidebook §8): never an endless spinner. */
export default function LoadRetry({ onRetry, what = 'this', className = '' }: { onRetry: () => void; what?: string; className?: string }) {
  return (
    <div className={`rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 ${className}`}>
      <span className="text-xs font-bold text-amber-900">Couldn’t load {what}. Check your connection.</span>
      <button type="button" onClick={onRetry} className="shrink-0 min-h-9 px-4 rounded-xl bg-[#1746b8] text-white text-xs font-extrabold cursor-pointer">Retry</button>
    </div>
  )
}

/** Resolve with the promise, or reject if it takes longer than ms (so a hung request turns into a Retry). */
export function withTimeout<T>(p: PromiseLike<T>, ms = 20000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms)
    Promise.resolve(p).then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e))
    )
  })
}
