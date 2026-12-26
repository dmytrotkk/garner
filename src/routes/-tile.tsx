import type { LinkProps } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { date, dayMs, monthShort } from '../core/format.ts'
import { named } from '../data/query.ts'
import { type Day, dayOf, monthOf } from '../data/schema.ts'
import { type Size, StatCard, type StatCardProps } from '../ui/stat-card.tsx'

const spans: Record<Size, string> = {
  small: '',
  medium: 'col-span-2',
  large: 'col-span-2 row-span-2',
  wide: 'col-span-full row-span-2',
}

export const year = 12

export const timeOf = (day: Day) => Date.parse(day)
export const startOf = (month: string) => Date.parse(`${month}-01`)

export const daysFrom = (start: number, count: number) =>
  Array.from({ length: count }, (_, index) => dayOf(start + index * dayMs))

export const trailing = (day: Day, count: number) =>
  Array.from({ length: count }, (_, index) =>
    monthOf(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - count + index, 1)),
  )

export const monthsIn = (from: Day, to: Day) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7)) +
  1

export const spanOf = (from: string, to: string) =>
  named({
    from: dayOf(startOf(from)),
    to: dayOf(Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5)), 0)),
  })

export const find = (q: string): LinkProps => ({ to: '/movements', search: { q } })
export const quoted = (words: string) => `"${words.replaceAll('"', ' ')}"`
export const onDay = (day: Day, flag = '') => find(`${flag} ${date(timeOf(day))}`.trim())
export const inMonth = (month: string, flag = '') =>
  find(`${flag} ${monthShort(startOf(month))} ${month.slice(0, 4)}`.trim())

export function Cell({ size, children }: { size: Size; children: ReactNode }) {
  return <div className={`grid min-w-0 grid-cols-1 grid-rows-1 ${spans[size]}`}>{children}</div>
}

export function Shell(card: StatCardProps & { size: Size }) {
  return (
    <Cell size={card.size}>
      <StatCard {...card} />
    </Cell>
  )
}
