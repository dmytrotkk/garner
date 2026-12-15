import { useState } from 'react'
import { monthName, percent, plural } from '../core/format.ts'
import { feeFlags } from '../data/query.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import type { Hue } from '../ui/hues.ts'
import { Rows } from '../ui/rows.tsx'
import { Tile } from '../ui/tile.tsx'
import { beatsOf, MonthRow, moneyIn, timesOf, type View, year } from './-blocks.tsx'
import type { Board, Cost } from './-board.ts'
import { Keys } from './-keys.tsx'
import { Money, useTell } from './-money.tsx'
import { find, inMonth, Shell, spanOf, startOf } from './-tile.tsx'

type Kind = Cost['kind']

const kinds = {
  exchange: { name: 'Exchanges', hue: 'blue' },
  payment: { name: 'Payments', hue: 'pink' },
  transfer: { name: 'Transfers', hue: 'purple' },
  charge: { name: 'Bank charges', hue: 'amber' },
} as const satisfies Record<Kind, { name: string; hue: Hue }>

const recentOf = ({ months, fees }: Board) => {
  const since = months.slice(-year)[0]?.key ?? ''
  return fees.filter(({ day }) => day >= since)
}

export const tolled = (board: Board) => sumOf(recentOf(board)) > 0

export function Fees({ size, board }: View) {
  const { months, through, currency } = board
  const [at, setAt] = useState<number | null>(null)
  const tell = useTell(currency)
  const list = months.slice(-year)
  const costs = recentOf(board)
  const total = sumOf(costs)
  const within = `in ${plural(list.length, 'month')}`
  const money = moneyIn(currency)
  const span = spanOf(list[0]?.key ?? '', list.at(-1)?.key ?? '')
  const opens = (query: string) => find(`${query} ${span}`)
  const card = { size, title: 'Fees', link: opens('fees') }
  if (size === 'medium')
    return (
      <Shell
        {...card}
        aside={
          <span>
            {money(total)} {within}
          </span>
        }
      >
        <Rows>
          {[...Map.groupBy(costs, ({ source }) => source.query).values()]
            .sort((a, b) => sumOf(b) - sumOf(a))
            .slice(0, 3)
            .flatMap((own) =>
              own
                .slice(0, 1)
                .map(({ kind, source }) => (
                  <MonthRow
                    key={source.query}
                    link={opens(source.query)}
                    name={source.name}
                    words={source.query}
                    lead={<Tile hue={kinds[kind].hue} icon={source.glyph} />}
                    leadLink={{ ...source.home, 'aria-label': source.place }}
                    note={[...new Set(own.map((cost) => cost.source.place))].join(', ')}
                    hue={kinds[kind].hue}
                    beats={beatsOf(through, own, 1)}
                    currency={currency}
                    detail={plural(own.length, 'time')}
                    value={money(sumOf(own))}
                  />
                )),
            )}
        </Rows>
      </Shell>
    )
  const byMonth = Map.groupBy(costs, ({ day }) => day.slice(0, 7))
  const on = (index: number) => byMonth.get(list[index]?.key ?? '') ?? []
  const layers = (Object.keys(kinds) as Kind[])
    .map((key) => ({
      key,
      ...kinds[key],
      link: opens(feeFlags[key]),
      values: list.map((_, index) =>
        Math.max(0, sumOf(on(index).filter((cost) => cost.kind === key))),
      ),
    }))
    .filter(({ values }) => values.some((value) => value > 0))
  const exchanged = sumOf(costs.filter(({ kind }) => kind === 'exchange'))
  const spent = list.reduce((sum, { out }) => sum + out, exchanged)
  const share = size !== 'small' && total < spent ? total / spent : 0
  return (
    <Shell
      {...card}
      figure={
        <Money
          value={{ amount: at === null ? total : sumOf(on(at)), currency }}
          live={at === null}
        />
      }
      caption={
        at === null
          ? `${within}${share >= 0.001 ? `, ${percent(share)} of spending` : ''}`
          : `in ${monthName(startOf(list[at]?.key ?? ''))}`
      }
      chart={
        <Columns
          label="Fees by month"
          times={timesOf(list)}
          layers={layers}
          split
          scale={tell && ((value) => tell(value, value < 1000 ? 'full' : 'compact'))}
          at={at}
          onAt={setAt}
          link={(index) => inMonth(list[index]?.key ?? '', 'fees')}
        />
      }
    >
      {size !== 'small' && (
        <Keys
          layers={
            at === null
              ? layers.map((layer) => ({
                  ...layer,
                  values: [layer.values.reduce((sum, value) => sum + value, 0)],
                }))
              : layers
          }
          index={at ?? 0}
          currency={currency}
          format="full"
        />
      )}
    </Shell>
  )
}
