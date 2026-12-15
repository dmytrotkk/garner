import { useState } from 'react'
import { percent, plural } from '../core/format.ts'
import { type Aim, Flow, type Station, type Stream } from '../ui/charts/flow.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import type { Hue } from '../ui/hues.ts'
import { Rows } from '../ui/rows.tsx'
import { Tile } from '../ui/tile.tsx'
import { huesOf } from './-balance-card.tsx'
import { beatsOf, MonthRow, moneyIn, type View, year } from './-blocks.tsx'
import type { Board, Hop, Purse } from './-board.ts'
import { Money, useTell } from './-money.tsx'
import { find, Shell, spanOf, trailing } from './-tile.tsx'

type End = Purse & { hue: Hue }

type Route = { from: End; to: End; hops: readonly Hop[]; value: number }

function routesOf(board: Board): readonly Route[] {
  const { hops, accounts, through } = board
  const since = trailing(through, year)[0] ?? ''
  const recent = hops.filter(({ day }) => day >= since)
  const colors = huesOf(board)
  const ends = new Map(
    accounts.map((account): [string, End] => [
      account.key,
      { ...account, hue: colors.get(account.key) ?? 'gray' },
    ]),
  )
  return [...Map.groupBy(recent, ({ from, to }) => `${from} ${to}`).values()]
    .flatMap((own) => {
      const [from, to] = [ends.get(own[0]?.from ?? ''), ends.get(own[0]?.to ?? '')]
      return from && to ? [{ from, to, hops: own, value: sumOf(own) }] : []
    })
    .sort((a, b) => b.value - a.value)
}

export const crossed = (board: Board) => routesOf(board).length > 0

type Side = { of: ReadonlyMap<string, string>; stations: readonly Station[] }

function sideOf(
  routes: readonly Route[],
  side: 'from' | 'to',
  room: number,
  link: Station['link'],
): Side {
  const ranked = [...Map.groupBy(routes, (route) => route[side].key)]
    .toSorted(([, a], [, b]) => sumOf(b) - sumOf(a))
    .flatMap(([, [route]]) => (route ? [route[side]] : []))
  const shown = ranked.length > room ? ranked.slice(0, room - 1) : ranked
  const rest = `${side} rest`
  return {
    of: new Map(
      ranked.map(({ key }, index) => [key, index < shown.length ? `${side} ${key}` : rest]),
    ),
    stations: [
      ...shown.map(({ key, name, hue, link }) => ({
        key: `${side} ${key}`,
        label: name,
        hue,
        link,
      })),
      ...(shown.length < ranked.length
        ? [{ key: rest, label: 'Other', hue: 'gray' as const, link }]
        : []),
    ],
  }
}

function graphOf(
  routes: readonly Route[],
  room: { rows: number; entries: number },
  link: Station['link'],
) {
  const from = sideOf(routes, 'from', room.entries, link)
  const to = sideOf(routes, 'to', room.rows, link)
  const streams = Map.groupBy(
    routes,
    (route) => `${from.of.get(route.from.key)} ${to.of.get(route.to.key)}`,
  )
  return {
    columns: [from.stations, to.stations],
    streams: [...streams.values()].flatMap((own): Stream[] => {
      const [a, b] = [from.of.get(own[0]?.from.key ?? ''), to.of.get(own[0]?.to.key ?? '')]
      return a && b ? [{ from: a, to: b, value: sumOf(own) }] : []
    }),
  }
}

export function Between({ size, board }: View) {
  const { through, currency } = board
  const [at, setAt] = useState<Aim | null>(null)
  const tell = useTell(currency)
  const routes = routesOf(board)
  const total = sumOf(routes)
  const months = trailing(through, year)
  const link = find(`transfers ${spanOf(months[0] ?? '', months.at(-1) ?? '')}`)
  const card = { size, title: 'Between accounts', link }
  const money = moneyIn(currency)
  if (size === 'medium')
    return (
      <Shell {...card} aside={<span>{money(total)} in 12 months</span>}>
        <Rows>
          {routes.slice(0, 3).map(({ from, to, hops, value }) => (
            <MonthRow
              key={`${from.key} ${to.key}`}
              link={to.link}
              name={to.name}
              note={`from ${from.name}`}
              words="transfers"
              lead={<Tile hue={to.hue} icon={to.glyph} />}
              hue={to.hue}
              beats={beatsOf(through, hops, 1)}
              currency={currency}
              detail={plural(hops.length, 'time')}
              value={money(value)}
            />
          ))}
        </Rows>
      </Shell>
    )
  return (
    <Shell
      {...card}
      figure={<Money value={{ amount: at?.value ?? total, currency }} live={at === null} />}
      caption={
        at
          ? `${at.label}, ${percent(at.value / total)}`
          : `moved in 12 months, ${plural(
              routes.reduce((count, { hops }) => count + hops.length, 0),
              'time',
            )}`
      }
      behind={
        <Flow
          label="Between accounts"
          clear={{ start: 96, end: 60, across: 0 }}
          graph={(room) => graphOf(routes, room, link)}
          format={(value, short) => tell?.(value, short ? 'rough' : 'full') ?? ''}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}
