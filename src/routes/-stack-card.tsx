import { Link, type LinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { plural } from '../core/format.ts'
import { sumOf } from '../ui/charts/layer.ts'
import { Glyph } from '../ui/glyph.tsx'
import { hueOf, MeshCard } from '../ui/mesh-card.tsx'
import type { Size } from '../ui/stat-card.tsx'
import { changeOf } from './-account-card.tsx'
import type { View } from './-blocks.tsx'
import type { Purse } from './-board.ts'
import { Money } from './-money.tsx'
import { Shell } from './-tile.tsx'

const room = { small: 3, medium: 4, large: 6, wide: 6 }

const looks = {
  small: 'h-6.5 items-center gap-1.5 px-2.5 text-caption **:data-icon:size-3.5',
  medium: 'h-7.5 items-center gap-2 px-3 text-body **:data-icon:size-4',
  large: 'h-11 items-center gap-2.5 px-3 text-nav **:data-icon:size-5',
  wide: 'flex-col p-2.5 text-body **:data-icon:size-6',
}

type CardProps = {
  size: Size
  name: string
  value: number
  link: LinkProps
  account?: Purse
  onPoint: () => void
}

function Card({ size, name, value, link, account, onPoint }: CardProps) {
  const shape = size === 'wide' ? 'inset-y-0 left-0 min-w-full' : 'inset-x-0 top-0'
  return (
    <Link
      {...link}
      onPointerEnter={onPoint}
      className="group/slot relative isolate min-h-0 min-w-0 flex-1 rounded-control"
    >
      <span className="absolute inset-0 flex transition motion-safe:group-hover/slot:-translate-y-1.5">
        <span className={`pointer-events-none absolute aspect-8/5 ${shape}`}>
          {account ? (
            <MeshCard {...account.paint} name={account.label} frame="head" />
          ) : (
            <span className="block h-full rounded-control border border-line bg-surface" />
          )}
        </span>
        <span
          data-hue={account && hueOf(account.paint)}
          className={`relative flex w-full min-w-0 font-medium ${looks[size]} ${account ? 'text-print' : 'text-dim'}`}
        >
          {account && <Glyph glyph={account.glyph} />}
          <span
            className={`flex min-w-0 ${size === 'wide' ? 'mt-auto flex-col' : 'flex-1 justify-between gap-3'}`}
          >
            <span className="truncate">{name}</span>
            <span className={size === 'wide' ? 'truncate' : ''}>
              <Money value={value} />
            </span>
          </span>
        </span>
      </span>
    </Link>
  )
}

export function Accounts({ size, board }: View) {
  const { accounts, points } = board
  const [at, setAt] = useState<Purse | null>(null)
  const shown = accounts.length > room[size] ? accounts.slice(0, room[size] - 1) : accounts
  const rest = accounts.slice(shown.length)
  const now = points.at(-1)
  const link = { to: now && now.crypto > now.cash ? '/crypto' : '/fiat' } as const
  const within = `in ${plural(accounts.length, 'account')}`
  const change = at && changeOf(board, at)
  return (
    <Shell
      size={size}
      title="Accounts"
      link={link}
      {...(size === 'medium'
        ? {
            aside: (
              <span>
                {change ?? (
                  <>
                    <Money value={sumOf(accounts)} /> {within}
                  </>
                )}
              </span>
            ),
          }
        : {
            figure: <Money value={at?.value ?? sumOf(accounts)} />,
            caption: at ? change : within,
          })}
      chart={
        <div
          onPointerLeave={() => setAt(null)}
          className={`relative flex min-h-0 grow px-1.5 pt-1.5 ${size === 'wide' ? 'pb-1.5' : 'flex-col'}`}
        >
          {shown.map((account) => (
            <Card
              key={account.key}
              size={size}
              name={account.name}
              value={account.value}
              link={account.link}
              account={account}
              onPoint={() => setAt(account)}
            />
          ))}
          {rest.length > 0 && (
            <Card
              size={size}
              name={`${rest.length} more`}
              value={sumOf(rest)}
              link={link}
              onPoint={() => setAt(null)}
            />
          )}
        </div>
      }
    />
  )
}
