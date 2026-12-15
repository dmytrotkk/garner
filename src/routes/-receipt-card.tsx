import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { month, monthName, plural } from '../core/format.ts'
import { type Block, Treemap } from '../ui/charts/treemap.tsx'
import { Banner, Line, Rule } from '../ui/receipt.tsx'
import type { Size } from '../ui/stat-card.tsx'
import {
  Apart,
  Labelled,
  moneyIn,
  useCategories,
  usually,
  usualOf,
  type View,
  wholeMonths,
} from './-blocks.tsx'
import { type Board, billOf, cents } from './-board.ts'
import { Brief } from './-brief.tsx'
import { useTell } from './-money.tsx'
import { inMonth, Shell, startOf } from './-tile.tsx'

const room: Record<Size, number> = { small: 5, medium: 4, large: 8, wide: 8 }

export const billed = (board: Board) => (wholeMonths(board).at(-1)?.out ?? 0) > 0

function useBill(board: Board) {
  const { currency, entries } = board
  const categoryOf = useCategories()
  const whole = wholeMonths(board)
  const bill = whole.at(-1)
  if (!bill) return null
  const { key, out, categories } = bill
  const link = inMonth(key, 'spent')
  const { usual = 0 } = usually(usualOf(board), ({ out }) => out)
  const told = (id: string | null) => {
    if (id === null) return { name: 'Other', hue: 'gray' as const, icon: null, link }
    const { words, ...category } = categoryOf(id)
    return { ...category, link: inMonth(key, words) }
  }
  return {
    ...bill,
    link,
    told,
    name: monthName(startOf(key)),
    apart: whole.length > 1 && (
      <Apart value={out} usual={usual} currency={currency} than=" usual" />
    ),
    money: moneyIn(currency),
    items: (room: number) =>
      billOf(bill, entries, room).map((item) => ({ ...item, category: told(item.id) })),
    blocks: [...categories]
      .filter(([, value]) => value > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([id, value]): Block => {
        const { icon, ...category } = told(id)
        return { key: id, value, ...category, ...(icon && { glyph: icon }) }
      }),
  }
}

type Bill = NonNullable<ReturnType<typeof useBill>>

function Slip({ bill, size }: { bill: Bill; size: Size }) {
  const { key, out, money, items } = bill
  const full = size === 'large' || size === 'wide'
  return (
    <div className="receipt paper cut-torn text-caption">
      <div className="paper-ink flex flex-col">
        {full && (
          <>
            <Banner />
            <span className="pt-2 text-center">{month(startOf(key))}</span>
            <Rule char="-" />
          </>
        )}
        {items(room[size]).map(({ id, value, category }) => (
          <span key={id} className="flex justify-between gap-2">
            <span className="min-w-0 truncate">{category.name}</span>
            {money(value)}
          </span>
        ))}
        <Rule char="-" />
        <div className="paper-tall flex justify-between gap-4">
          <span>Total</span>
          <span>{money(out)}</span>
        </div>
        {full && bill.in > 0 && (
          <div className="flex flex-col pt-2">
            <Line label="Money in">{money(bill.in)}</Line>
            <Line label="Kept">{money((cents(bill.in) - cents(out)) / 100)}</Line>
          </div>
        )}
      </div>
    </div>
  )
}

const Dated = ({ name, apart }: Pick<Bill, 'name' | 'apart'>) => (
  <>
    in {name}
    {apart && <>, {apart}</>}
  </>
)

export function Receipt({ size, board }: View) {
  const bill = useBill(board)
  const tell = useTell(board.currency)
  const [at, setAt] = useState<Block | null>(null)
  if (!bill) return null
  const { out, link, name, apart, money, blocks } = bill
  const card = { size, title: 'Monthly receipt', link }
  if (size === 'small')
    return (
      <Shell
        {...card}
        figure={money(out)}
        caption={<Dated name={name} apart={apart} />}
        chart={
          <div className="slip-rise pointer-events-none flex flex-col px-1.5 pt-1.5 transition motion-safe:group-hover:-translate-y-1.5">
            <div className="paper-lift">
              <Slip bill={bill} size={size} />
            </div>
          </div>
        }
      />
    )
  return (
    <Shell
      {...card}
      figure={at ? money(at.value) : name}
      caption={at ? at.name : apart}
      under={
        <div className="-mb-4 -ml-4 flex min-h-0 flex-1 flex-col pt-2">
          <Treemap
            label="Spending by category"
            blocks={blocks}
            rest={link}
            tell={tell}
            at={at}
            onAt={setAt}
          />
        </div>
      }
      aside={
        <div className="slip-hang pointer-events-none -mt-4">
          <div
            className={`paper-lift -mt-2 transition motion-safe:group-hover:translate-y-1.5 ${size === 'medium' ? 'slip-slim' : ''}`}
          >
            <Slip bill={bill} size={size} />
          </div>
        </div>
      }
    />
  )
}

export function Split({ size, board }: View) {
  const bill = useBill(board)
  if (!bill) return null
  const { out, link, name, apart, money, items } = bill
  const card = { size, title: 'Spent by category', link }
  if (size !== 'large') {
    const list = items(size === 'small' ? 3 : 6).map(({ id, value, category }) => ({
      key: id ?? 'other',
      name: category.name,
      link: category.link,
      lead: <Labelled category={category} size="sm" />,
      aside: money(value),
    }))
    return (
      <Shell {...card} figure={money(out)} caption={<Dated name={name} apart={apart} />}>
        <div className="-mx-2 -my-1 mt-auto grid auto-cols-fr grid-flow-col gap-x-4">
          <Brief items={list.slice(0, 3)} />
          {list.length > 3 && <Brief items={list.slice(3)} />}
        </div>
      </Shell>
    )
  }
  return (
    <Shell {...card} figure={money(out)} caption={<Dated name={name} apart={apart} />}>
      <div className="-mx-2 -my-1 mt-auto flex flex-col">
        {items(room[size]).map(({ id, count, value, category }) => (
          <Link
            key={id}
            {...category.link}
            className="relative flex h-8 items-center gap-2 rounded-thumb px-2 transition hover:bg-fill"
          >
            <Labelled category={category} size="sm" />
            <span className="min-w-0 flex-1 truncate">{category.name}</span>
            <span className="text-caption text-faint">{count > 0 && plural(count, 'payment')}</span>
            <span className="min-w-24 text-right">{money(value)}</span>
          </Link>
        ))}
      </div>
    </Shell>
  )
}
