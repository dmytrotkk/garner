import { Link, type LinkProps } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

export type Size = 'small' | 'medium' | 'large' | 'wide'

export type StatCardProps = {
  title: string
  link?: LinkProps | undefined
  figure?: ReactNode
  caption?: ReactNode
  under?: ReactNode
  aside?: ReactNode
  size?: Size | undefined
  chart?: ReactNode
  behind?: ReactNode
  children?: ReactNode
}

export function StatCard(props: StatCardProps) {
  const { title, link, figure, caption, under, aside, size, chart, behind, children } = props
  return (
    <section className="group relative flex min-w-0 flex-col gap-3 rounded-surface border border-line bg-surface p-4">
      {behind && (
        <div className="pointer-events-none absolute inset-0 z-1 flex flex-col overflow-clip rounded-surface">
          {behind}
        </div>
      )}
      <header className={`flex items-start justify-between gap-3 ${under ? 'grow' : ''}`}>
        <div className={`flex min-w-0 flex-col ${under ? 'grow self-stretch' : ''}`}>
          <h2 className={`flex text-dim ${link ? 'transition group-hover:text-ink' : ''}`}>
            {link ? (
              <Link
                {...link}
                data-fan
                className="flex min-w-0 gap-0.5 after:absolute after:inset-0"
              >
                <span className="truncate">{title}</span>
                <span className="opacity-0 transition group-hover:opacity-100">
                  <ChevronRight aria-hidden="true" className="arrow-4" />
                </span>
              </Link>
            ) : (
              <span className="truncate">{title}</span>
            )}
          </h2>
          {figure && (
            <span className={size === 'small' ? 'text-heading' : 'text-title'}>{figure}</span>
          )}
          {caption && <span className="truncate text-caption text-faint">{caption}</span>}
          {under}
        </div>
        {aside && (
          <div
            className={`relative z-1 flex shrink-0 gap-2 text-caption text-faint leading-5 ${under ? 'self-stretch' : ''}`}
          >
            {aside}
          </div>
        )}
      </header>
      {children}
      {chart && (
        <div className="-mx-4 -mb-4 flex min-h-0 grow basis-64 flex-col overflow-clip rounded-b-surface">
          {chart}
        </div>
      )}
    </section>
  )
}

type KeyProps = { color: string; link?: LinkProps | undefined; children: ReactNode }

export function Key({ color, link, children }: KeyProps) {
  const look = 'flex min-w-0 items-center gap-1.5'
  const inside = (
    <>
      <svg width={8} height={8} aria-hidden="true" className="shrink-0">
        <rect width={8} height={8} rx={3} fill={color} />
      </svg>
      {children}
    </>
  )
  return link ? (
    <Link {...link} className={`relative ${look} transition hover:text-ink`}>
      {inside}
    </Link>
  ) : (
    <span className={look}>{inside}</span>
  )
}
