import type { LinkProps } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { percent } from '../core/format.ts'
import {
  type Aim,
  Flow,
  type Graph,
  type Room,
  type Station,
  type Stream,
} from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import type { Hue } from '../ui/hues.ts'
import { Segmented } from '../ui/segmented.tsx'
import { useCategories, type View, wholeMonths } from './-blocks.tsx'
import { type Board, colored, type Entry, type Purse } from './-board.ts'
import { sourceHues } from './-categories.tsx'
import { root } from './-data.ts'
import { Money, useTell } from './-money.tsx'
import { find, Shell, spanOf } from './-tile.tsx'

export type Piece = Station & { value: number }

type Shop = Piece & { end: string }

type End = Pick<Purse, 'key' | 'name' | 'link'> & { hue: Hue }

export type Crossed = { from: End; to: End; value: number }

type Crossing = {
  columns: readonly [readonly Piece[], readonly Piece[]]
  streams: readonly Stream[]
}

type Categories = ReturnType<typeof useCategories>

const sideOf = ({ kind, categoryId }: Entry) =>
  `${kind === 'received' ? 'in' : 'out'} ${categoryId}`

export const ranked = <Each extends { value: number }>(list: readonly Each[]) =>
  list.filter(({ value }) => value > 0).toSorted((a, b) => b.value - a.value)

export const fold = (
  list: readonly Piece[],
  room: number,
  key: string,
  link: LinkProps,
): readonly Piece[] =>
  list.length > room
    ? [
        ...list.slice(0, room - 1),
        { key, label: 'Other', hue: 'gray', link, value: sumOf(list.slice(room - 1)) },
      ]
    : list

function endsOf(routes: readonly Crossed[], side: 'from' | 'to', room: number, link: LinkProps) {
  const pieces = ranked(
    [...Map.groupBy(routes, (route) => route[side].key).values()].flatMap((own) =>
      own.slice(0, 1).map((route) => {
        const { key, name, hue, link } = route[side]
        return { key: `${side} ${key}`, label: name, hue, link, value: sumOf(own) }
      }),
    ),
  )
  const rest = `${side} rest`
  const stations = fold(pieces, room, rest, link)
  const shown = new Set(stations.map(({ key }) => key))
  const keyOf = (route: Crossed) => {
    const key = `${side} ${route[side].key}`
    return shown.has(key) ? key : rest
  }
  return { stations, keyOf }
}

export function crossing(
  routes: readonly Crossed[],
  { rows, entries }: Pick<Room, 'rows' | 'entries'>,
  link: LinkProps,
): Crossing {
  const from = endsOf(routes, 'from', entries, link)
  const to = endsOf(routes, 'to', rows, link)
  const streams = Map.groupBy(routes, (route) => `${from.keyOf(route)} ${to.keyOf(route)}`)
  return {
    columns: [from.stations, to.stations],
    streams: [...streams.values()].flatMap((own) =>
      own
        .slice(0, 1)
        .map((route) => ({ from: from.keyOf(route), to: to.keyOf(route), value: sumOf(own) })),
    ),
  }
}

function read(
  entries: readonly Entry[],
  categoryOf: Categories,
  sources: ReadonlyMap<string, Hue>,
) {
  const groups = [...Map.groupBy(entries, sideOf)].map(([key, own]) => {
    const id = own[0]?.categoryId ?? ''
    const { name, hue, link } = categoryOf(id)
    return {
      own,
      piece: { key, label: name, hue: sources.get(id) ?? hue, link, value: sumOf(own) },
    }
  })
  const ins = ranked(groups.map(({ piece }) => piece))
  const outs = ranked(groups.map(({ piece }) => ({ ...piece, value: -piece.value })))
  const shops = ranked(
    groups.flatMap(({ own, piece: { key: end, hue } }) =>
      [...Map.groupBy(own, ({ party }) => party)].map(
        ([{ key, name, link }, each]): Shop => ({
          key: `${end} ${key}`,
          label: name,
          hue,
          link,
          end,
          value: -sumOf(each),
        }),
      ),
    ),
  )
  const [came, spent] = [sumOf(ins), sumOf(outs)]
  return { ins, outs, shops, came, spent, whole: Math.max(came, spent) }
}

type Flowed = ReturnType<typeof read>

function paidFrom(
  board: Board,
  entries: readonly Entry[],
  categoryOf: Categories,
): readonly Crossed[] {
  const owners = new Map(
    colored(board).flatMap((account) => account.moves.map(({ key }) => [key, account] as const)),
  )
  const paid = entries.filter(({ kind }) => kind !== 'received')
  const payments = [...Map.groupBy(paid, ({ categoryId }) => categoryId)].flatMap(([id, own]) => {
    const to = { key: id, ...categoryOf(id) }
    const payers = ranked(
      [...Map.groupBy(own, ({ key }) => owners.get(key))].flatMap(([from, each]) =>
        from ? [{ from, to, value: -sumOf(each) }] : [],
      ),
    )
    const share = -sumOf(own) / sumOf(payers)
    return share > 0 ? payers.map((payer) => ({ ...payer, value: payer.value * share })) : []
  })
  return payments.some(({ from }) => from !== payments[0]?.from) ? payments : []
}

function byCategory({ outs, shops }: Flowed, rows: number, link: LinkProps): Crossing {
  const ends = fold(outs, rows, 'other', link)
  const shown = shops.filter(({ end }) => ends.some(({ key }) => key === end)).slice(0, rows)
  const placed = ends.flatMap(({ key }) => shown.filter(({ end }) => end === key))
  return {
    columns: [ends, placed],
    streams: placed.map(({ key, end, value }) => ({ from: end, to: key, value })),
  }
}

export const full = 640
const split = 400

function graphOf(
  flowed: Flowed,
  payments: readonly Crossed[],
  { width, rows, entries }: Room,
  link: LinkProps,
): Graph {
  const { ins, came, spent } = flowed
  const [kept, short] = [came - spent, spent - came]
  const sources: readonly Piece[] =
    short > 0
      ? [
          ...fold(ins, entries - 1, 'rest', link).toReversed(),
          { key: 'balance', label: 'From balance', hue: 'mint', link, value: short },
        ]
      : fold(ins, entries, 'rest', link).toReversed()
  const hub: Station = {
    key: 'hub',
    link,
    quiet: true,
    ...(short > 0 ? { label: 'Spent', hue: 'red' } : { label: 'Came in', hue: 'green' }),
  }
  const stay = kept > 0 && ({ key: 'kept', label: 'Kept', hue: 'green', link } as const)
  const wide = width >= full
  const apart = wide || (width >= split && entries > 1 && sources.length > 1)
  const {
    columns: [ends, placed],
    streams,
  } =
    wide && payments.length
      ? crossing(payments, { rows, entries: rows }, link)
      : byCategory(flowed, rows, link)
  return {
    columns: [...(apart ? [sources] : []), [hub], ends, ...(wide ? [placed] : [])],
    ...(stay && { ground: stay }),
    streams: [
      ...(apart ? sources.map(({ key, value }) => ({ from: key, to: 'hub', value })) : []),
      ...ends.map(({ key, value }) => ({ from: 'hub', to: key, value })),
      ...(stay ? [{ from: 'hub', to: stay.key, value: kept }] : []),
      ...(wide ? streams : []),
    ],
  }
}

const ranges = [
  { value: '1', label: '1M' },
  { value: '3', label: '3M' },
  { value: '12', label: '1Y' },
  { value: 'all', label: 'All' },
] as const

type Range = (typeof ranges)[number]['value']

export const clears = {
  small: { start: 88, end: 84, across: 32 },
  medium: { start: 96, end: 56, across: 144 },
  large: { start: 140, end: 60, across: 112 },
  wide: { start: 128, end: 60, across: 0 },
} as const

export function MoneyFlow({ size, board }: View) {
  const { scope, entries, currency } = board
  const { categories } = root.useLoaderData()
  const categoryOf = useCategories()
  const tell = useTell(currency)
  const [at, setAt] = useState<Aim | null>(null)
  const [chosen, choose] = useState<Range>('1')
  const past = useMemo(() => wholeMonths(board).map(({ key }) => key), [board])
  const options = ranges.filter(({ value }) => value === 'all' || Number(value) < past.length)
  const range = options.some(({ value }) => value === chosen) ? chosen : 'all'
  const keys = range === 'all' ? past : past.slice(-Number(range))
  const [from = '', to = ''] = [keys[0], keys.at(-1)]
  const inside = useMemo(
    () => entries.filter(({ day }) => day.slice(0, 7) >= from && day.slice(0, 7) <= to),
    [entries, from, to],
  )
  const flowed = read(inside, categoryOf, sourceHues(categories))
  const payments = scope === 'cash' ? paidFrom(board, inside, categoryOf) : []
  const { came, spent, whole } = flowed
  if (!to) return null
  const span = spanOf(from, to)
  const facts =
    came < spent
      ? [
          { name: 'Came in', value: came },
          { name: 'From balance', value: spent - came },
        ]
      : [
          { name: 'Spent', value: spent },
          { name: 'Kept', value: came - spent },
        ]
  return (
    <Shell
      size={size}
      title="Money flow"
      link={find(span)}
      figure={<Money value={{ amount: at?.value ?? whole, currency }} live={at === null} />}
      caption={
        at
          ? `${at.label}, ${percent(at.value / whole)}`
          : `${came < spent ? 'spent' : 'came in'}, ${span}`
      }
      aside={
        size !== 'small' &&
        options.length > 1 && (
          <Segmented label="Range" value={range} options={options} onChange={choose} />
        )
      }
      behind={
        whole > 0 && (
          <Flow
            key={range}
            label="Money flow"
            clear={clears[size]}
            graph={(room) => graphOf(flowed, payments, room, find(span))}
            format={(value, short) => tell?.(value, short ? 'rough' : 'full') ?? ''}
            at={at}
            onAt={setAt}
          />
        )
      }
    >
      {whole > 0 && (size === 'large' || size === 'wide') && (
        <span
          className={`flex text-caption text-dim ${size === 'wide' ? 'gap-4' : 'flex-col gap-1'}`}
        >
          {facts.map(({ name, value }) => (
            <span key={name} className="flex gap-1.5">
              {name}
              <span className="text-faint">
                <Money value={{ amount: value, currency }} format="rough" />{' '}
                {percent(value / whole)}
              </span>
            </span>
          ))}
        </span>
      )}
    </Shell>
  )
}
