import type { ReactNode } from 'react'
import { mark } from './logo.tsx'

export const Feed = () => <div aria-hidden="true"> </div>

export const Rule = ({ char, width = 42 }: { char: '-' | '='; width?: number }) => (
  <div aria-hidden="true" className="overflow-hidden whitespace-nowrap text-right">
    {char.repeat(width)}
  </div>
)

export const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <span>{label}</span>
    <span className="text-right">{children}</span>
  </div>
)

const Mark = () => (
  <svg viewBox={mark.viewBox} aria-hidden="true" className="paper-mark fill-current">
    <path d={mark.d} />
  </svg>
)

export const Name = () => (
  <span className="paper-serif paper-double flex items-center gap-2.5">
    <Mark />
    Garner
  </span>
)

export const Banner = () => (
  <div className="flex justify-center self-stretch bg-ink text-surface">
    <Name />
  </div>
)
