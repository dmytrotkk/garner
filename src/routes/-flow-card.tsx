import type { LinkProps } from '@tanstack/react-router'
import { type ComponentProps, useMemo, useState } from 'react'
import { percent } from '../core/format.ts'
import { type Aim, Flow, type Graph, type Station } from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { Segmented } from '../ui/segmented.tsx'
import { useCategories, type View, wholeMonths } from './-blocks.tsx'
import type { Entry } from './-board.ts'
import { Money, useTell } from './-money.tsx'
import { find, Shell, spanOf } from './-tile.tsx'

export type Piece = Station & { value: number }

type Shop = Piece & { end: string }

type Categories = ReturnType<typeof useCategories>

const sideOf = ({ kind, categoryId }: Entry) =>
  `${kind === 'received' ? 'in' : 'out'} ${categoryId}`

export const ranked = <Each extends Piece>(list: readonly Each[]) =>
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

function read(entries: readonly Entry[], categoryOf: Categories) {
  const groups = [...Map.groupBy(entries, sideOf)].map(([key, own]) => {
    const { name, hue, link } = categoryOf(own[0]?.categoryId ?? '')
    return { own, piece: { key, label: name, hue, link, value: sumOf(own) } }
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

const full = 640
const split = 400

function graphOf(
  { ins, outs, shops, came, spent }: Flowed,
  { width, rows, entries }: Parameters<ComponentProps<typeof Flow>['graph']>[0],
  link: LinkProps,
): Graph {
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
  const ends = fold(outs, rows, 'other', link)
  const stay = kept > 0 && ({ key: 'kept', label: 'Kept', hue: 'green', link } as const)
  const wide = width >= full
  const apart = wide || (width >= split && entries > 1 && sources.length > 1)
  const shown = shops.filter(({ end }) => ends.some(({ key }) => key === end)).slice(0, rows)
  const placed = ends.flatMap(({ key }) => shown.filter(({ end }) => end === key))
  return {
    columns: [...(apart ? [sources] : []), [hub], ends, ...(wide ? [placed] : [])],
    ...(stay && { ground: stay }),
    streams: [
      ...(apart ? sources.map(({ key, value }) => ({ from: key, to: 'hub', value })) : []),
      ...ends.map(({ key, value }) => ({ from: 'hub', to: key, value })),
      ...(stay ? [{ from: 'hub', to: stay.key, value: kept }] : []),
      ...(wide ? placed.map(({ key, end, value }) => ({ from: end, to: key, value })) : []),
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
  const { entries, currency } = board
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
  const flowed = read(inside, categoryOf)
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
            graph={(room) => graphOf(flowed, room, find(span))}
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
