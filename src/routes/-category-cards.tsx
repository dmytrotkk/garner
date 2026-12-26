import type { LinkProps } from '@tanstack/react-router'
import { useState } from 'react'
import { dayMs, monthName, percent, plural, quantity, sentence } from '../core/format.ts'
import { isMonthEnd } from '../data/query.ts'
import { Columns } from '../ui/charts/columns.tsx'
import { sumOf } from '../ui/charts/layer.ts'
import {
  moneyIn,
  monthsFor,
  opening,
  ordinal,
  Pace,
  useCategories,
  usually,
  usualOf,
  type View,
  wholeMonths,
} from './-blocks.tsx'
import { type Board, cents, counted, flowOf, pageOf, spanned } from './-board.ts'
import { MixCard } from './-mix-card.tsx'
import { Cell, daysFrom, find, inMonth, Shell, startOf, trailing, year } from './-tile.tsx'

const yearOf = ({ through }: Board) => Number(through.slice(0, 4))

function useHue(board: Board) {
  const categoryOf = useCategories()
  const page = pageOf(board)
  return page ? categoryOf(page.categoryId).hue : 'blue'
}

const countedIn = (board: Board, each: number) =>
  counted(board).filter(({ day }) => day.startsWith(`${each}`))

export function compared(board: Board) {
  const past = yearOf(board) - 1
  const months = wholeMonths(board).filter(({ key }) => key.startsWith(`${past}`))
  return months.length === year && countedIn(board, past).length > 0
}

export function Yearly({ size, board }: View) {
  const hue = useHue(board)
  const now = yearOf(board)
  const [start, end] = [Date.UTC(now, 0), Date.UTC(now + 1, 0)]
  return (
    <Pace
      title={`${sentence(flowOf(board))} in ${now}`}
      link={opening(board, (query) => find(`${query} ${now}`))}
      size={size}
      board={board}
      days={daysFrom(start, (end - start) / dayMs)}
      mark={5}
      parts={[{ key: 'year', hue, entries: countedIn(board, now) }]}
      before={[countedIn(board, now - 1)]}
      than={`${now - 1}`}
    />
  )
}

export function Payments({ size, board }: View) {
  const { through, currency, focus } = board
  const hue = useHue(board)
  const [at, setAt] = useState<number | null>(null)
  const byMonth = Map.groupBy(
    counted(board).filter(({ kind, value }) => kind !== 'fee' && value > 0),
    ({ day }) => day.slice(0, 7),
  )
  const paid = (key: string) => byMonth.get(key) ?? []
  const each = (keys: readonly string[]) => {
    const own = keys.flatMap(paid)
    return own.length ? sumOf(own) / own.length : null
  }
  const keys = trailing(through, monthsFor(size))
  const key = keys.at(at ?? -1) ?? ''
  const past = usualOf(board)
  const [now, before] = [each([key]), each(past.map((month) => month.key))]
  const money = moneyIn(currency)
  const usual = usually(past, (month) => paid(month.key).length) ?? 0
  return (
    <Shell
      size={size}
      title={`Payments in ${monthName(startOf(key))}`}
      link={opening(board, (query) => inMonth(key, query))}
      figure={plural(paid(key).length, 'payment')}
      caption={
        focus?.on === 'merchant' ? (
          `usually ${quantity(Math.round(usual))} a month`
        ) : (
          <>
            {now !== null && <>{money(now, 'rough')} each</>}
            {now !== null && before !== null && ', '}
            {before !== null && <>usually {money(before, 'rough')}</>}
          </>
        )
      }
      chart={
        <Columns
          label="Payments by month"
          times={keys.map(startOf)}
          layers={[{ key: 'payments', hue, values: keys.map((month) => paid(month).length) }]}
          usual={usual}
          running={!isMonthEnd(through)}
          scale={quantity}
          at={at}
          onAt={setAt}
          link={(index) => opening(board, (query) => inMonth(keys[index] ?? '', query))}
        />
      }
    />
  )
}

const sharesOf = (board: Board) =>
  (pageOf(board)?.among ?? []).filter(({ value }) => cents(value) > 0)

export function shared(board: Board) {
  const shares = sharesOf(board)
  return shares.length > 1 && shares.some(({ id }) => id === pageOf(board)?.id)
}

export function Share({ size, board }: View) {
  const categoryOf = useCategories()
  const page = pageOf(board)
  const shares = sharesOf(board)
  const own = shares.find(({ id }) => id === page?.id)
  if (!page || !own) return null
  const received = page.flow === 'received'
  const whole = received ? 'income' : 'spending'
  const main = categoryOf(page.categoryId)
  const inside = page.on === 'merchant' && page.categoryId
  const filed = shares.filter(({ id }) => id)
  const rank = filed.filter(({ value }) => value > own.value).length + 1
  const home: LinkProps = inside ? main.link : { to: '/categories' }
  const all =
    page.on === 'category'
      ? plural(filed.length, 'category', 'categories')
      : plural(filed.length, received ? 'payer' : 'merchant')
  return (
    <Cell size={size}>
      <MixCard
        title={`Share of ${inside ? main.name : whole}`}
        link={home}
        size={size}
        currency={board.currency}
        figure={percent(own.value / sumOf(shares))}
        caption={`${ordinal(rank)} of ${all} ${spanned(board.months)}`}
        blocks={shares.map((share) => {
          const { id, value, party } = share
          const { name, link, icon } = party ? { ...party, icon: party.glyph } : categoryOf(id)
          return {
            key: id,
            name,
            hue: share === own ? main.hue : 'gray',
            strong: share === own,
            value,
            link: share === own ? home : link,
            glyph: icon,
          }
        })}
      />
    </Cell>
  )
}
