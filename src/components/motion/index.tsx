'use client'

import type { ReactNode } from 'react'

/** Expand in place: wrap a panel that appears under its row so it grows open (height from 0) instead of popping in. */
export function Grow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className="gen-grow">
      <div className={className}>{children}</div>
    </div>
  )
}

/** Crossfade an icon (or short label) with scale + blur whenever `state` changes. */
export function Morph({ state, children, className = '' }: { state: string | number | boolean; children: ReactNode; className?: string }) {
  return (
    <span key={String(state)} className={`gen-morph ${className}`}>
      {children}
    </span>
  )
}
