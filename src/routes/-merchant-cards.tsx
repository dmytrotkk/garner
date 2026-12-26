import { type ReactNode, useState } from 'react'
import { dayMonth, plural } from '../core/format.ts'
import { Dots } from '../ui/charts/dots.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import { Rows } from '../ui/rows.tsx'
import type { Size } from '../ui/stat-card.tsx'
import {
  beatsOf,
  fair,
  flowing,
  MonthRow,
  medianOf,
  moneyIn,
  rowOf,
  useCategories,
  usualOf,
  type View,
} from './-blocks.tsx'
import { type Board, type Booked, cents } from './-board.ts'
import { sum, useScale } from './-money.tsx'
import { fit } from './-settle.ts'
import { Shell, startOf, timeOf, trailing, year } from './-tile.tsx'

const often = 2
const repeated = 3

const bookedOn = ({ focus }: Board) => (focus?.on === 'merchant' ? focus.booked : [])

const paidTo = (board: Board) => bookedOn(board).filter(({ value }) => value > 0)

export function regular(board: Board) {
  if (board.focus?.on !== 'merchant') return true
  const paid = paidTo(board)
  const counts = usualOf(board).map(
    ({ key }) => paid.filter(({ day }) => day.startsWith(key)).length,
  )
  return fair(counts) && medianOf(counts) >= often
}

export const steady = (board: Board) =>
  regular(board) && (board.focus?.on !== 'merchant' || fair(usualOf(board).map(flowing(board))))

type Group = { own: readonly Booked[]; last: Booked; count: number; value: number }

const grouped = (board: Board, by: (booked: Booked) => string): readonly Group[] =>
  [...Map.groupBy(bookedOn(board), by).values()]
    .flatMap((own) => {
      const paid = own.filter(({ value }) => value > 0)
      const [last, value] = [paid.at(-1), sumOf(own)]
      return last && cents(value) > 0 ? [{ own, last, count: paid.length, value }] : []
    })
    .sort((a, b) => b.value - a.value)

const absolute = (quantity: bigint) => (quantity < 0n ? -quantity : quantity)

export const namesOf = (board: Board) => grouped(board, ({ said }) => said)

export function amountsOf(board: Board) {
  const again = grouped(board, ({ assetId, quantity }) => `${assetId} ${absolute(quantity)}`)
    .map((group) => ({ ...group, count: group.count * 2 - group.own.length }))
    .filter(({ count }) => count >= repeated)
  const times = again.reduce((all, { count }) => all + count, 0)
  return times * 2 >= paidTo(board).length ? again : []
}

export function Each({ size, board }: View) {
  const { through, currency } = board
  const categoryOf = useCategories()
  const scale = useScale(currency)
  const [at, setAt] = useState<number | null>(null)
  const payments = paidTo(board)
  const values = payments.map(({ value }) => value)
  const usual = medianOf(values)
  const [least, most] = [Math.min(...values), Math.max(...values)]
  const pointed = at === null ? undefined : payments[at]
  const money = moneyIn(currency)
  const months = trailing(through, year).map(startOf)
  return (
    <Shell
      size={size}
      title="Each payment"
      figure={money(pointed?.value ?? usual)}
      caption={
        pointed ? (
          `on ${dayMonth(timeOf(pointed.day))}, ${categoryOf(pointed.categoryId).name}`
        ) : cents(least) === cents(most) ? (
          'every time'
        ) : (
          <>
            typical, from {money(least)} to {money(most)}
          </>
        )
      }
      aside={size !== 'small' && plural(payments.length, 'payment')}
      chart={
        <Dots
          label="Each payment by day and amount"
          dots={payments.map(({ key, day, value, categoryId }) => ({
            key,
            time: timeOf(day),
            value,
            hue: categoryOf(categoryId).hue,
          }))}
          to={timeOf(through)}
          marks={months}
          usual={usual}
          scale={scale}
          at={at}
          onAt={setAt}
        />
      }
    />
  )
}

type GroupsProps = {
  size: Size
  board: Board
  title: string
  list: readonly Group[]
  told: (group: Group) => { name: string } | { name: ReactNode; label: string; note: string }
}

function Groups({ size, board, title, list, told }: GroupsProps) {
  const { through, currency, focus } = board
  const categoryOf = useCategories()
  const whole = sumOf(list)
  return (
    <Shell size={size} title={title} aside={focus?.within}>
      <Rows>
        {list.slice(0, fit(size)).map((group) => {
          const { own, last, count, value } = group
          const category = categoryOf(last.categoryId)
          return (
            <MonthRow
              key={last.key}
              {...rowOf(board, category, last.party, value / whole)}
              {...told(group)}
              hue={category.hue}
              beats={beatsOf(through, own)}
              currency={currency}
              lit={year}
              detail={plural(count, 'time')}
              value={moneyIn(currency)(value)}
            />
          )
        })}
      </Rows>
    </Shell>
  )
}

export function Names({ size, board }: View) {
  return (
    <Groups
      size={size}
      board={board}
      title="By name"
      list={namesOf(board)}
      told={({ last }) => ({ name: last.memo ?? last.party.name })}
    />
  )
}

export function Amounts({ size, board }: View) {
  return (
    <Groups
      size={size}
      board={board}
      title="Repeated amounts"
      list={amountsOf(board)}
      told={({ last }) => ({
        name: sum(last.assetId, absolute(last.quantity)),
        label: 'Paid by month',
        note: `last on ${dayMonth(timeOf(last.day))}`,
      })}
    />
  )
}
