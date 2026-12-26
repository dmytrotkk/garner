import { Link, type LinkProps, useLocation, useRouter } from '@tanstack/react-router'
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
  waiting?: boolean
  size?: Size | undefined
  chart?: ReactNode
  behind?: ReactNode
  children?: ReactNode
}

export function StatCard(props: StatCardProps) {
  const { title, figure, caption, under, aside, waiting, size, chart, behind, children } = props
  const router = useRouter()
  const here = useLocation({ select: ({ href }) => href.split('#')[0] })
  const link = props.link && router.buildLocation(props.link).href !== here ? props.link : undefined
  return (
    <section className="group relative flex min-w-0 flex-col gap-3 rounded-surface border border-line bg-surface p-4">
      {behind && (
        <div className="pointer-events-none absolute inset-0 z-1 flex flex-col overflow-clip rounded-surface">
          {behind}
        </div>
      )}
      <header className={under ? 'flex grow items-start justify-between gap-3' : 'flow-root'}>
        {aside && (
          <div
            className={`relative z-1 flex shrink-0 gap-2 text-caption text-faint leading-5 ${under ? 'order-last self-stretch' : 'float-right ml-3'}`}
          >
            {aside}
          </div>
        )}
        {waiting && (
          <svg
            width={8}
            height={8}
            role="img"
            aria-label="Needs your attention"
            className="float-right mt-1.5 ml-3 fill-negative"
          >
            <circle cx={4} cy={4} r={4} />
          </svg>
        )}
        <div className={under ? 'flex min-w-0 grow flex-col self-stretch' : 'contents'}>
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
            <span className={`block ${size === 'small' ? 'text-heading' : 'text-title'}`}>
              {figure}
            </span>
          )}
          {caption && <span className="block truncate text-caption text-faint">{caption}</span>}
          {under}
        </div>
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
