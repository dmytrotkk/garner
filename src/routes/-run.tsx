import { SignatureIcon } from '@hugeicons/core-free-icons'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from 'lucide-react'
import { Fragment, useEffect, useEffectEvent, useState } from 'react'
import { day, plural } from '../core/format.ts'
import type { Move } from '../data/discovery.ts'
import { Button } from '../ui/button.tsx'
import { Card } from '../ui/card.tsx'
import type { Hue } from '../ui/hues.ts'
import { Icon, type IconSvgElement } from '../ui/icon.tsx'
import { Months } from '../ui/months.tsx'
import { Morph } from '../ui/morph.tsx'
import { TokenIcon } from '../ui/token.tsx'
import { Amount } from './-money.tsx'

export type Face = { line: string; note: string; button: string; hue: Hue; wrap?: boolean }

export type Meter = {
  list: number
  load: number
  price: number
  at: 0 | 1 | 2 | 3
  failed: boolean
}

export type Row = { id: string; tx: string; wallet: string; time: number; moves: readonly Move[] }

export const remaining = (ms: number) => {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'Less than a minute left'
  if (minutes < 60) return `About ${plural(minutes, 'minute')} left`
  const rest = minutes % 60
  return `About ${plural(Math.floor(minutes / 60), 'hour')}${rest ? ` ${plural(rest, 'minute')}` : ''} left`
}

const beat = 400

const upcoming = (pool: readonly Row[], head: Row | undefined) =>
  pool.length
    ? pool[Math.max(pool.findIndex(({ id }) => id === head?.id) + 1, pool.length - 5)]
    : undefined

function useRoll(pool: readonly Row[]) {
  const [rows, setRows] = useState<readonly Row[]>(() => pool.slice(-5).toReversed())
  const [leaving, setLeaving] = useState(false)
  if (!pool.length && rows.length && !leaving) setLeaving(true)
  const behind = !leaving && upcoming(pool, rows[0]) !== undefined
  const roll = useEffectEvent(() =>
    setRows((shown) => {
      const next = upcoming(pool, shown[0])
      return next ? [next, ...shown.filter(({ id }) => id !== next.id)].slice(0, 6) : shown
    }),
  )

  useEffect(() => {
    if (!behind) return
    const timer = setInterval(roll, beat)
    return () => clearInterval(timer)
  }, [behind])

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => {
      setRows([])
      setLeaving(false)
    }, 500)
    return () => clearTimeout(timer)
  }, [leaving])

  return { rows, leaving }
}

const slots = [
  'translate-y-0',
  'translate-y-11',
  'translate-y-22',
  'translate-y-33',
  'translate-y-44',
  'translate-y-55 opacity-0',
] as const

const meters = [
  { key: 'list', label: 'Listing', hue: 'blue', span: 'col-span-1' },
  { key: 'load', label: 'Loading', hue: 'indigo', span: 'col-span-4' },
  { key: 'price', label: 'Pricing', hue: 'amber', span: 'col-span-1' },
] as const

function Bar({ meter }: { meter: Meter }) {
  return (
    <div className="grid grid-cols-6 gap-1">
      {meters.map(({ key, label, hue, span }, at) => (
        <progress
          key={key}
          aria-label={label}
          max={1}
          value={meter[key]}
          data-hue={meter.at === 3 ? 'green' : meter.failed && at === meter.at ? 'red' : hue}
          className={`meter h-1 w-full ${span}`}
        />
      ))}
    </div>
  )
}

const kinds = {
  received: { label: 'Received', hue: 'green', icon: ArrowDownLeft },
  sent: { label: 'Sent', hue: 'gray', icon: ArrowUpRight },
  swapped: { label: 'Swapped', hue: 'blue', icon: ArrowLeftRight },
  signed: { label: 'Signed', hue: 'gray', icon: SignatureIcon },
} satisfies Record<string, { label: string; hue: Hue; icon: IconSvgElement }>

const amounts = (moves: readonly Move[]) =>
  moves.map((move, index) => (
    <Fragment key={`${move.coin} ${move.amount}`}>
      {index > 0 && ', '}
      <Amount value={Math.abs(move.amount)} symbol={move.symbol} />
    </Fragment>
  ))

function Item({ row, loaded }: { row: Row; loaded: boolean }) {
  const ins = row.moves.filter(({ amount }) => amount > 0)
  const outs = row.moves.filter(({ amount }) => amount < 0)
  const swapped = ins.length > 0 && outs.length > 0
  const kind =
    kinds[swapped ? 'swapped' : ins.length ? 'received' : outs.length ? 'sent' : 'signed']
  const badge = ins[0] ?? outs[0]
  return (
    <div
      className={`roll flex h-full items-center gap-3 border-line border-b starting:-translate-y-11 starting:opacity-0 ${loaded ? '' : 'opacity-40 grayscale'}`}
    >
      <span className="relative h-8 w-10 shrink-0">
        <span
          data-hue={kind.hue}
          className="grid size-8 place-items-center rounded-tile bg-tile text-tile **:data-icon:size-4"
        >
          <Icon icon={kind.icon} />
        </span>
        {badge && (
          <span className="absolute -top-0.5 right-1 rounded-control ring-2 ring-surface">
            <TokenIcon id={badge.coin} symbol={badge.symbol} size="sm" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-1 gap-2">
        <span className="font-medium">{kind.label}</span>
        <span className="truncate">
          {swapped ? (
            <>
              {amounts(outs)} for <span className="text-positive">{amounts(ins)}</span>
            </>
          ) : (
            <span className={ins.length ? 'text-positive' : ''}>{amounts(row.moves)}</span>
          )}
        </span>
      </span>
      <span className="text-dim">{row.wallet}</span>
      <span className="w-24 shrink-0 text-right text-dim">{day(row.time)}</span>
    </div>
  )
}

function Feed({ rows, loaded }: { rows: readonly Row[]; loaded: ReadonlySet<string> }) {
  const { rows: shown, leaving } = useRoll(rows)
  const empty = !rows.length || leaving
  return (
    <div className="relative h-55 overflow-hidden">
      <div
        aria-hidden="true"
        className={`roll absolute inset-0 flex flex-col ${empty ? '' : 'opacity-0'}`}
      >
        {slots.slice(0, 5).map((slot) => (
          <div key={slot} className="flex h-11 shrink-0 items-center gap-3 border-line border-b">
            <span className="relative h-8 w-10 shrink-0">
              <span className="block size-8 rounded-tile bg-fill" />
              <span className="absolute -top-0.5 right-1 rounded-control bg-surface ring-2 ring-surface">
                <span className="block size-3.5 rounded-control bg-fill" />
              </span>
            </span>
            <span className="flex flex-1 gap-2">
              <span className="h-2 w-14 rounded-chip bg-fill" />
              <span className="h-2 w-16 rounded-chip bg-fill" />
            </span>
            <span className="h-2 w-8 rounded-chip bg-fill" />
            <span className="flex w-24 shrink-0 justify-end">
              <span className="h-2 w-20 rounded-chip bg-fill" />
            </span>
          </div>
        ))}
      </div>
      <ul className={`roll absolute inset-0 ${empty ? 'opacity-0' : ''}`}>
        {shown.map((row, at) => (
          <li key={row.id} className={`roll absolute inset-x-0 top-0 h-11 ${slots[at]}`}>
            <Item row={row} loaded={loaded.has(row.tx)} />
          </li>
        ))}
      </ul>
    </div>
  )
}

const rest: Meter = { list: 0, load: 0, price: 0, at: 0, failed: false }

type Props = {
  face: Face
  live: boolean
  busy: boolean
  disabled: boolean
  onPress: () => void
  meter: Meter | null
  rows: readonly Row[]
  loaded: ReadonlySet<string>
}

export function RunCard({ face, live, busy, disabled, onPress, meter, rows, loaded }: Props) {
  const clip = face.wrap ? '' : 'truncate'
  return (
    <Card>
      <div className="flex flex-col">
        <div className="flex items-center gap-3">
          <Months hue={face.hue} live={live} />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className={`${clip} ${face.hue === 'red' ? 'text-negative' : 'font-medium'}`}>
              {face.wrap ? face.line : <Morph text={face.line} />}
            </p>
            <p className={`${clip} text-dim`}>
              {face.wrap ? face.note : <Morph text={face.note} />}
            </p>
          </div>
          <Button variant={busy ? 'secondary' : 'primary'} disabled={disabled} onClick={onPress}>
            <Morph text={face.button} />
          </Button>
        </div>
        <div data-shown={meter !== null} inert={meter === null} className="fold">
          <div className="overflow-hidden">
            <div className="pt-4">
              <Bar meter={meter ?? rest} />
            </div>
            <div data-shown={busy || rows.length > 0} className="fold">
              <div>
                <div className="pt-3">
                  <Feed rows={rows} loaded={loaded} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}
