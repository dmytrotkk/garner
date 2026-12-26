import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

export function Rows({ children }: { children: ReactNode }) {
  return <div className="rows -mx-2 -mt-1 -mb-2">{children}</div>
}

export type RowProps = {
  link?: LinkProps | undefined
  name: ReactNode
  note: ReactNode
  lead: ReactNode
  leadLink?: LinkProps & { 'aria-label': string }
  chart?: ReactNode
  detail?: ReactNode
  value: ReactNode
}

export function Row({ link, name, note, lead, leadLink, chart, detail, value }: RowProps) {
  return (
    <div
      className={`relative col-span-full grid h-10 grid-cols-subgrid items-center rounded-control px-2 ${link ? 'transition hover:bg-fill' : ''}`}
    >
      {leadLink ? (
        <Link {...leadLink} className="relative z-1 rounded-tile transition hover:opacity-70">
          {lead}
        </Link>
      ) : (
        lead
      )}
      <span className="col-start-2 flex min-w-0 flex-col pl-3">
        {link ? (
          <Link {...link} className="truncate font-medium after:absolute after:inset-0">
            {name}
          </Link>
        ) : (
          <span className="truncate font-medium">{name}</span>
        )}
        <span className="truncate text-caption text-faint">{note}</span>
      </span>
      {chart && (
        <span data-chart className="col-start-3 pl-4">
          {chart}
        </span>
      )}
      <span className="col-start-4 flex flex-col pl-4 text-right">
        {value}
        {detail && <span className="text-caption text-faint">{detail}</span>}
      </span>
    </div>
  )
}
