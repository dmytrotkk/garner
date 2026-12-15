import { Link, type LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'

type Item = {
  key: string
  name: string
  link: LinkProps
  lead: ReactNode
  aside: ReactNode
}

export function Brief({ items }: { items: readonly Item[] }) {
  return (
    <div className="flex flex-col">
      {items.map(({ key, name, link, lead, aside }) => (
        <Link
          key={key}
          {...link}
          className="relative flex h-6 items-center gap-2 rounded-thumb px-2 text-caption text-ink transition hover:bg-fill"
        >
          {lead}
          <span className="min-w-0 flex-1 truncate">{name}</span>
          <span className="text-faint">{aside}</span>
        </Link>
      ))}
    </div>
  )
}
