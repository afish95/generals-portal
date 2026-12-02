'use client'

import { Fragment } from 'react'

const URL_RE = /((?:https?:\/\/|www\.)[^\s<]+[^\s<.,:;"')\]!?])/gi

/** Text with web links turned into tappable links that open in a new tab. */
export default function Linkify({ text, className = 'underline underline-offset-2 break-all' }: { text: string; className?: string }) {
  const parts = text.split(URL_RE)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={p.startsWith('http') ? p : `https://${p}`}
            target="_blank"
            rel="noopener noreferrer"
            className={className}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
    </>
  )
}
