import { useState } from 'react'
import { date, dayMonth, dayMs, plural } from '../core/format.ts'
import { type Point, totalAt } from '../data/history.ts'
import type { Day } from '../data/schema.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { type Step, Steps } from '../ui/charts/steps.tsx'
import { Segmented } from '../ui/segmented.tsx'
import { classes, moneyIn, usually, usualOf, type View } from './-blocks.tsx'
import { type Board, cents, monthsAhead, rounded, yearDays } from './-board.ts'
import { Gain, Money, useScale, useTell } from './-money.tsx'
import { Shell, startOf, timeOf, year } from './-tile.tsx'
import { type Range, ranges, sinceIn } from './-trend-card.tsx'

type Told = Step & { said: string }
type Part = Omit<Told, 'from' | 'to'> & { value: number }

const ends = ['then', 'now']

function changesIn(board: Board, from: Point, to: Point): readonly Told[] {
  const inside = ({ day }: { day: Day }) => day > from.day && day <= to.day
  const own = board.entries.filter(inside)
  const came = sumOf(own.filter(({ kind }) => kind === 'received'))
  const spent = sumOf(own) - came
  const moved = sumOf(board.accounts.flatMap(({ moves }) => moves.filter(inside))) - came - spent
  const coins = sumOf(board.deals.filter(inside))
  const [start, end] = [rounded(totalAt(from)), rounded(totalAt(to))]
  const parts: readonly Part[] = [
    { key: 'in', label: 'Came in', hue: 'green', said: 'came in', value: came },
    { key: 'spent', label: 'Spent', hue: 'red', said: 'spent', value: spent },
    {
      key: 'moved',
      label: moved > 0 ? 'Moved in' : 'Moved out',
      note: moved > 0 ? 'from other accounts' : 'to other accounts',
      hue: 'purple',
      said: 'in transfers',
      value: moved,
    },
    {
      key: 'coins',
      label: 'Crypto',
      note: coins > 0 ? 'coins sold' : 'coins bought',
      hue: classes.crypto,
      said: coins > 0 ? 'from coins sold' : 'paid for coins',
      value: coins,
    },
  ]
  const rest: Part = {
    key: 'rest',
    label: 'Other',
    note: 'rates and gaps',
    hue: 'blue',
    said: 'rates, prices, exchanges and gaps',
    value: end - start - sumOf(parts),
  }
  let level = start
  return [
    {
      key: 'then',
      label: 'You had',
      note: date(timeOf(from.day)),
      hue: 'gray',
      said: `on ${date(timeOf(from.day))}`,
      from: 0,
      to: start,
    },
    ...[...parts.toSorted((a, b) => Math.sign(b.value) - Math.sign(a.value)), rest]
      .filter(({ value }) => cents(value))
      .map(({ value, ...told }) => {
        const from = level
        level += value
        return { ...told, from, to: level }
      }),
    {
      key: 'now',
      label: 'You have',
      note: 'now',
      hue: classes.cash,
      said: 'now',
      from: 0,
      to: end,
    },
  ]
}

export const shifted = ({ points, accounts }: Board) =>
  points.length > 1 && accounts.some(({ moves }) => moves.length > 0)

export function Changed({ size, board }: View) {
  const { points, currency } = board
  const [chosen, choose] = useState<Range>('365')
  const [at, setAt] = useState<number | null>(null)
  const tell = useTell(currency)
  const since = sinceIn(points.map(({ day }) => timeOf(day)))
  const options = ranges.filter(({ value }) => value === 'all' || since(value) > 0)
  const range = options.some(({ value }) => value === chosen) ? chosen : 'all'
  const [first, last] = [points[since(range)], points.at(-1)]
  if (!first || !last) return null
  const steps = changesIn(board, first, last)
  const step = at === null ? undefined : steps[at]
  const isEnd = ({ key }: Step) => ends.includes(key)
  return (
    <Shell
      size={size}
      title="What changed"
      link={{ to: '/fiat' }}
      figure={
        step && isEnd(step) ? (
          <Money value={{ amount: step.to, currency }} />
        ) : (
          <Gain
            amount={step ? step.to - step.from : rounded(totalAt(last) - totalAt(first))}
            currency={currency}
          />
        )
      }
      caption={step ? step.said : `since ${date(timeOf(first.day))}`}
      aside={
        options.length > 1 && (
          <Segmented label="Range" value={range} options={options} onChange={choose} />
        )
      }
      chart={
        <Steps
          label="What changed"
          steps={steps}
          tell={
            tell &&
            ((step) =>
              isEnd(step)
                ? tell(step.to, 'compact')
                : `${step.to > step.from ? '+' : ''}${tell(step.to - step.from, 'compact')}`)
          }
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}

const usualOut = (board: Board) => usually(usualOf(board), ({ out }) => out) ?? 0

const cashOf = ({ points }: Board) => points.at(-1)?.cash ?? 0

export const lasting = (board: Board) => cents(usualOut(board)) > 0 && cents(cashOf(board)) > 0

const lengthOf = (months: number) =>
  months < 1
    ? plural(Math.max(1, Math.floor((months * yearDays) / year)), 'day')
    : months < year * 2
      ? plural(Math.floor(months), 'month')
      : plural(Math.floor(months / year), 'year')

export function Runway({ size, board }: View) {
  const { today, currency } = board
  const [at, setAt] = useState<number | null>(null)
  const scale = useScale(currency)
  const [cash, usual] = [cashOf(board), usualOut(board)]
  const months = monthsAhead(today).map((key) => {
    const time = startOf(key)
    const away = Math.max(0, time - timeOf(today)) / dayMs
    return { time, left: Math.max(0, cash - (usual * year * away) / yearDays) }
  })
  const month = at === null ? undefined : months[at]
  const told = at === 0 ? 'today' : month && `left on ${dayMonth(month.time)}`
  const money = moneyIn(currency)
  return (
    <Shell
      size={size}
      title="If income stopped"
      link={{ to: '/fiat' }}
      figure={month ? money(month.left) : `Lasts ${lengthOf(cash / usual)}`}
      caption={told ?? <>at the usual {money(usual, 'compact')} a month</>}
      chart={
        <Columns
          label="Cash left by month"
          times={months.map(({ time }) => time)}
          layers={[{ key: 'cash', hue: classes.cash, values: months.map(({ left }) => left) }]}
          scale={scale}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}
